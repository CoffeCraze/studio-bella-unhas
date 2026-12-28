/* ============================================================
   Studio Bella Unhas — shared/agenda-core.js
   Regras de negócio puras (sem DOM e sem armazenamento).
   Usado no navegador (window.AgendaCore) e no servidor (Node).
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgendaCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_PIN = '1234';

  /* Configuração pública (o PIN nunca faz parte dela) */
  var DEFAULT_CONFIG = {
    studioName: 'Studio Bella Unhas',
    whatsapp: '5511999999999',
    instagram: '@studiobellaunhas',
    address: 'Rua das Flores, 123 — Centro, São Paulo/SP',
    openTime: '09:00',
    closeTime: '19:00',
    lunchStart: '12:00',
    lunchEnd: '13:00',
    workdays: [2, 3, 4, 5, 6],
    slotStep: 30,
    minNoticeMin: 30
  };

  var SERVICES = [
    { id: 'manicure-classica', name: 'Manicure Clássica', desc: 'Cutilagem, lixamento, hidratação e esmaltação tradicional.', price: 45, duration: 45, icon: 'polish' },
    { id: 'pedicure-classica', name: 'Pedicure Clássica', desc: 'Cuidado completo nos pés com esfoliação, cutilagem e esmaltação.', price: 55, duration: 60, icon: 'foot' },
    { id: 'combo-maos-pes', name: 'Combo Mãos e Pés', desc: 'Manicure e pedicure clássicas na mesma visita, com desconto especial.', price: 90, duration: 105, icon: 'combo', popular: true },
    { id: 'esmaltacao-gel', name: 'Esmaltação em Gel', desc: 'Alta duração, brilho intenso e acabamento impecável por até 3 semanas.', price: 95, duration: 90, icon: 'gel' },
    { id: 'manutencao-gel', name: 'Manutenção de Gel', desc: 'Remoção cuidadosa, nivelamento e nova esmaltação em gel.', price: 75, duration: 75, icon: 'refresh' },
    { id: 'alongamento-fibra', name: 'Alongamento em Fibra', desc: 'Alongamento resistente e natural, com formato personalizado.', price: 170, duration: 120, icon: 'sparkle' },
    { id: 'nail-design', name: 'Nail Design', desc: 'Decoração autoral: francesinha, traços, degradê, glitter e pedrarias.', price: 40, duration: 45, icon: 'brush' }
  ];

  var DAY_NAMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var DAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  var MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var STATUSES = ['agendado', 'concluido', 'cancelado'];

  /* ---------- Erros ---------- */
  function err(message, code) {
    var e = new Error(message);
    e.code = code || 'VALIDATION';
    return e;
  }

  /* ---------- Utilidades gerais ---------- */
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function capitalize(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }
  function digits(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function money(v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ','); }

  function canonPhone(raw) {
    var d = digits(raw);
    if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
    return d;
  }
  function formatPhone(raw) {
    var d = digits(raw);
    if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return d;
  }

  /* ---------- Datas e horários ---------- */
  function toMin(hhmm) {
    if (typeof hhmm !== 'string') return NaN;
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return NaN;
    var h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return NaN;
    return h * 60 + mi;
  }
  function fromMin(min) { return pad2(Math.floor(min / 60)) + ':' + pad2(min % 60); }
  function toISO(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fromISO(iso) {
    var p = String(iso).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function isISO(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
    var d = fromISO(s);
    return !isNaN(d.getTime()) && toISO(d) === s;
  }
  function addDays(iso, n) { var d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); }

  /* "Agora" no fuso do studio: { dateISO, minutes, iso, ms } */
  function nowInfo(instant, tz) {
    var d = instant instanceof Date ? instant : (instant === undefined || instant === null ? new Date() : new Date(instant));
    if (!tz) {
      return { dateISO: toISO(d), minutes: d.getHours() * 60 + d.getMinutes(), iso: d.toISOString(), ms: d.getTime() };
    }
    var map = {};
    try {
      new Intl.DateTimeFormat('en-CA', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(d).forEach(function (p) { map[p.type] = p.value; });
    } catch (e) {
      return nowInfo(d, null);
    }
    var h = Number(map.hour); if (h === 24) h = 0;
    return {
      dateISO: map.year + '-' + map.month + '-' + map.day,
      minutes: h * 60 + Number(map.minute),
      iso: d.toISOString(),
      ms: d.getTime()
    };
  }
  function nowParts(now) {
    if (now && typeof now === 'object' && typeof now.dateISO === 'string' && typeof now.minutes === 'number') return now;
    return nowInfo(now, null);
  }
  function todayISO(now) { return nowParts(now).dateISO; }
  function nowMin(now) { return nowParts(now).minutes; }
  function nowIso(now) {
    if (now && typeof now === 'object' && typeof now.iso === 'string') return now.iso;
    return (now ? new Date(now) : new Date()).toISOString();
  }

  function formatDateLong(iso) {
    var d = fromISO(iso);
    return DAY_NAMES[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTH_NAMES[d.getMonth()] + ' de ' + d.getFullYear();
  }
  function formatDateShort(iso) {
    var d = fromISO(iso);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function formatDuration(min) {
    min = Number(min) || 0;
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + 'h' + (m ? pad2(m) : '');
  }

  /* ---------- Configuração ---------- */
  function normalizeConfig(stored) {
    var cfg = {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) { cfg[k] = DEFAULT_CONFIG[k]; });
    if (stored && typeof stored === 'object') {
      Object.keys(DEFAULT_CONFIG).forEach(function (k) {
        if (stored[k] !== undefined && stored[k] !== null && stored[k] !== '') cfg[k] = stored[k];
      });
    }
    cfg.workdays = (Array.isArray(cfg.workdays) ? cfg.workdays : DEFAULT_CONFIG.workdays.slice())
      .map(Number).filter(function (d, i, arr) { return d >= 0 && d <= 6 && arr.indexOf(d) === i; });
    if (!cfg.workdays.length) cfg.workdays = DEFAULT_CONFIG.workdays.slice();
    cfg.whatsapp = digits(cfg.whatsapp);
    cfg.slotStep = Number(cfg.slotStep) || 30;
    if (!isFinite(cfg.slotStep) || cfg.slotStep < 5 || cfg.slotStep > 120) cfg.slotStep = 30;
    cfg.minNoticeMin = isNaN(Number(cfg.minNoticeMin)) ? DEFAULT_CONFIG.minNoticeMin : Number(cfg.minNoticeMin);
    ['openTime', 'closeTime', 'lunchStart', 'lunchEnd'].forEach(function (k) {
      cfg[k] = (typeof cfg[k] === 'string' && !isNaN(toMin(cfg[k]))) ? cfg[k].trim() : DEFAULT_CONFIG[k];
    });
    return cfg;
  }

  function validateConfig(next) {
    var cfg = {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) { cfg[k] = next ? next[k] : undefined; });

    cfg.whatsapp = digits(cfg.whatsapp);
    if (cfg.whatsapp.length < 10 || cfg.whatsapp.length > 15) throw err('Informe o WhatsApp com DDI e DDD (ex.: 5511999999999).');
    var open = toMin(cfg.openTime), close = toMin(cfg.closeTime);
    if (isNaN(open) || isNaN(close)) throw err('Horários de abertura e fechamento inválidos.');
    if (open >= close) throw err('O horário de abertura precisa ser anterior ao de fechamento.');
    var ls = toMin(cfg.lunchStart), le = toMin(cfg.lunchEnd);
    if (isNaN(ls) || isNaN(le)) throw err('Preencha o início e o fim do almoço (ou use o mesmo horário para desativar).');
    if (ls > le) throw err('O início do almoço precisa ser anterior ao fim.');
    if (ls < open || le > close) throw err('O horário de almoço precisa estar dentro do expediente.');
    cfg.workdays = (Array.isArray(cfg.workdays) ? cfg.workdays : []).map(Number)
      .filter(function (d, i, arr) { return d >= 0 && d <= 6 && arr.indexOf(d) === i; });
    if (!cfg.workdays.length) throw err('Selecione pelo menos um dia de atendimento.');
    cfg.minNoticeMin = Number(cfg.minNoticeMin);
    if (isNaN(cfg.minNoticeMin) || cfg.minNoticeMin < 0 || cfg.minNoticeMin > 240) throw err('O aviso mínimo deve ficar entre 0 e 240 minutos.');
    cfg.slotStep = Number(cfg.slotStep) || 30;
    if (!isFinite(cfg.slotStep) || cfg.slotStep < 5 || cfg.slotStep > 120) {
      throw err('O intervalo entre horários deve ficar entre 5 e 120 minutos.');
    }
    cfg.instagram = String(cfg.instagram || '').trim().slice(0, 40);
    cfg.address = String(cfg.address || '').trim().slice(0, 140);
    cfg.studioName = String(cfg.studioName || DEFAULT_CONFIG.studioName).trim().slice(0, 60);
    cfg.openTime = cfg.openTime.trim();
    cfg.closeTime = cfg.closeTime.trim();
    cfg.lunchStart = cfg.lunchStart.trim();
    cfg.lunchEnd = cfg.lunchEnd.trim();
    return cfg;
  }

  function mergeConfig(current, patch) {
    var base = normalizeConfig(current || {});
    var next = {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) {
      next[k] = (patch && patch[k] !== undefined) ? patch[k] : base[k];
    });
    return validateConfig(next);
  }

  function validatePin(pin) {
    var p = digits(pin);
    if (!/^\d{4,8}$/.test(p)) throw err('O PIN deve ter de 4 a 8 números.');
    return p;
  }

  /* Mantém apenas os campos públicos da configuração */
  function publicConfig(cfg) { return normalizeConfig(cfg); }

  /* ---------- Serviços ---------- */
  function getServices() { return clone(SERVICES); }
  function getService(id) {
    for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].id === id) return clone(SERVICES[i]);
    return null;
  }

  /* ---------- Disponibilidade ---------- */
  function intervalOverlap(aS, aE, bS, bE) { return aS < bE && aE > bS; }
  function isWorkday(cfgOrState, dateISO) {
    var cfg = (cfgOrState && cfgOrState.config) ? cfgOrState.config : cfgOrState;
    cfg = normalizeConfig(cfg);
    return cfg.workdays.indexOf(fromISO(dateISO).getDay()) !== -1;
  }

  /* Intervalos ocupados do dia. Aceita state.busy (público) ou state.appointments/blocks (servidor). */
  function busyForDate(state, dateISO) {
    var out = [];
    if (Array.isArray(state.busy)) {
      state.busy.forEach(function (b) {
        if (b && b.date === dateISO) out.push({ start: toMin(b.start), end: toMin(b.end) });
      });
      return out;
    }
    (state.appointments || []).forEach(function (a) {
      if (a.date === dateISO && a.status !== 'cancelado') out.push({ start: toMin(a.start), end: toMin(a.end) });
    });
    (state.blocks || []).forEach(function (b) {
      if (b.date === dateISO) out.push({ start: toMin(b.start), end: toMin(b.end) });
    });
    return out;
  }

  /* Horários livres (HH:MM) para um serviço em um dia */
  function getAvailableSlots(state, dateISO, serviceId, now) {
    var service = getService(serviceId);
    if (!service || !isISO(dateISO)) return [];
    var cfg = normalizeConfig(state && state.config);
    if (!isWorkday(cfg, dateISO)) return [];
    var today = todayISO(now);
    if (dateISO < today) return [];

    var open = toMin(cfg.openTime), close = toMin(cfg.closeTime);
    var lunchS = toMin(cfg.lunchStart), lunchE = toMin(cfg.lunchEnd);
    var step = cfg.slotStep || 30;
    var busy = busyForDate(state || {}, dateISO);
    var minStart = dateISO === today ? nowMin(now) + cfg.minNoticeMin : -1;
    var slots = [];

    for (var s = open; s + service.duration <= close; s += step) {
      var e = s + service.duration;
      if (dateISO === today && s < minStart) continue;
      if (lunchE > lunchS && intervalOverlap(s, e, lunchS, lunchE)) continue;
      var conflict = false;
      for (var i = 0; i < busy.length; i++) {
        if (intervalOverlap(s, e, busy[i].start, busy[i].end)) { conflict = true; break; }
      }
      if (!conflict) slots.push(fromMin(s));
    }
    return slots;
  }

  /* Classifica um dia para o calendário: past | closed | free | full */
  function dayStatus(state, dateISO, serviceId, now) {
    var today = todayISO(now);
    if (dateISO < today) return 'past';
    var cfg = normalizeConfig(state && state.config);
    if (!isWorkday(cfg, dateISO)) return 'closed';
    if (dateISO === today && nowMin(now) + cfg.minNoticeMin >= toMin(cfg.closeTime)) return 'full';
    return getAvailableSlots(state, dateISO, serviceId, now).length ? 'free' : 'full';
  }

  /* Próximo horário livre a partir de uma data (busca em até N dias) */
  function nextAvailableSlot(state, serviceId, startISO, maxDays, now) {
    startISO = startISO || todayISO(now);
    maxDays = maxDays || 45;
    for (var i = 0; i < maxDays; i++) {
      var day = addDays(startISO, i);
      var slots = getAvailableSlots(state, day, serviceId, now);
      if (slots.length) return { date: day, time: slots[0] };
    }
    return null;
  }

  /* ---------- Agendamentos ---------- */
  function newId(prefix) { return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function newProtocol(existing) {
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var list = existing || [];
    for (var attempt = 0; attempt < 40; attempt++) {
      var code = '';
      for (var i = 0; i < 6; i++) code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
      code = 'BL-' + code;
      if (!list.some(function (a) { return a.protocol === code; })) return code;
    }
    return 'BL-' + Date.now().toString(36).toUpperCase().slice(-6);
  }

  /* Cria um agendamento com validação completa. Lança Error com mensagem amigável. */
  function createAppointment(state, payload, now) {
    payload = payload || {};
    var service = getService(payload.serviceId);
    if (!service) throw err('Escolha um serviço válido.');
    if (!isISO(payload.date)) throw err('Escolha uma data válida.');
    if (!payload.start || isNaN(toMin(payload.start))) throw err('Escolha um horário disponível.');

    var name = String(payload.clientName || '').trim().replace(/\s+/g, ' ');
    if (name.length < 3) throw err('Informe seu nome completo.');
    if (name.length > 80) throw err('O nome pode ter no máximo 80 caracteres.');

    var phone = canonPhone(payload.clientPhone);
    if (phone.length !== 10 && phone.length !== 11) throw err('Informe um WhatsApp válido com DDD.');

    var email = String(payload.clientEmail || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw err('Informe um e-mail válido ou deixe em branco.');
    if (email.length > 120) throw err('E-mail muito longo.');

    var notes = String(payload.notes || '').trim().slice(0, 240);
    var today = todayISO(now);
    if (payload.date < today) throw err('Não é possível agendar em datas passadas.');
    var cfg = normalizeConfig(state && state.config);
    if (!isWorkday(cfg, payload.date)) throw err('O studio não atende nesse dia da semana.');

    var startMin = toMin(payload.start);
    var startStr = fromMin(startMin);
    if (startMin + service.duration > toMin(cfg.closeTime)) throw err('Esse horário ultrapassa o fim do expediente.');

    var slots = getAvailableSlots(state, payload.date, service.id, now);
    if (slots.indexOf(startStr) === -1) {
      throw err('Ops! Esse horário acabou de ser reservado ou não está mais disponível. Escolha outro, por favor.', 'SLOT_TAKEN');
    }

    var appointment = {
      id: newId('ag'),
      protocol: newProtocol((state && state.appointments) || []),
      serviceId: service.id,
      serviceName: service.name,
      price: service.price,
      duration: service.duration,
      date: payload.date,
      start: startStr,
      end: fromMin(startMin + service.duration),
      clientName: name,
      clientPhone: phone,
      clientEmail: email,
      notes: notes,
      status: 'agendado',
      createdAt: nowIso(now)
    };
    return appointment;
  }

  function isFutureAppointment(appt, now) {
    var today = todayISO(now);
    if (appt.date > today) return true;
    if (appt.date < today) return false;
    return toMin(appt.start) > nowMin(now);
  }

  /* Cancelamento pela cliente: exige código + agendamento futuro em aberto */
  function cancelByClient(state, id, protocol, now) {
    var all = (state && state.appointments) || [];
    var found = null;
    for (var i = 0; i < all.length; i++) if (all[i].id === id) { found = all[i]; break; }
    if (!found) throw err('Agendamento não encontrado.');
    if (String(protocol || '').trim().toUpperCase() !== String(found.protocol || '').toUpperCase()) {
      throw err('Código de atendimento inválido.');
    }
    if (found.status !== 'agendado') throw err('Apenas agendamentos em aberto podem ser cancelados.');
    if (!isFutureAppointment(found, now)) throw err('Apenas agendamentos futuros podem ser cancelados.');
    found.status = 'cancelado';
    found.canceledAt = nowIso(now);
    return found;
  }

  function setAppointmentStatus(state, id, status, now) {
    if (STATUSES.indexOf(status) === -1) throw err('Status inválido.');
    var all = (state && state.appointments) || [];
    var found = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) {
        all[i].status = status;
        if (status === 'cancelado') all[i].canceledAt = nowIso(now);
        else delete all[i].canceledAt;
        found = all[i];
        break;
      }
    }
    if (!found) throw err('Agendamento não encontrado.');
    return found;
  }

  /* Busca por código de atendimento ou WhatsApp (DDD + número) */
  function findAppointments(state, query, now) {
    var q = String(query || '').trim();
    if (!q) return [];
    var qu = q.toUpperCase();
    var qd = canonPhone(q);
    var all = (state && state.appointments) || [];
    var list = all.filter(function (a) {
      if (a.protocol && a.protocol.toUpperCase() === qu) return true;
      if (qd.length >= 8) {
        var pd = canonPhone(a.clientPhone);
        if (pd === qd) return true;
        if (qd.length >= 9 && pd.slice(-qd.length) === qd) return true;
      }
      return false;
    });
    var today = todayISO(now);
    list.sort(function (a, b) {
      var ka = a.date + a.start, kb = b.date + b.start;
      var ua = a.date >= today, ub = b.date >= today;
      if (ua && ub) return ka < kb ? -1 : ka > kb ? 1 : 0;
      if (ua !== ub) return ua ? -1 : 1;
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
    return list;
  }

  /* ---------- Bloqueios de horário ---------- */
  function createBlock(state, payload, now) {
    payload = payload || {};
    if (!isISO(payload.date)) throw err('Informe uma data válida para o bloqueio.');
    var s = toMin(payload.start), e = toMin(payload.end);
    if (isNaN(s) || isNaN(e)) throw err('Informe o início e o fim do bloqueio.');
    if (s >= e) throw err('O início do bloqueio precisa ser anterior ao fim.');
    if (payload.date < todayISO(now)) throw err('Não é possível bloquear uma data passada.');
    return {
      id: newId('bl'),
      date: payload.date,
      start: fromMin(s),
      end: fromMin(e),
      reason: String(payload.reason || '').trim().slice(0, 60) || 'Indisponível',
      createdAt: nowIso(now)
    };
  }

  function removeBlock(state, id) {
    var all = (state && state.blocks) || [];
    var next = all.filter(function (b) { return b.id !== id; });
    if (next.length === all.length) throw err('Bloqueio não encontrado.');
    state.blocks = next;
    return true;
  }

  /* ---------- Dados públicos ---------- */
  /* Intervalos ocupados (sem nenhum dado pessoal) de hoje em diante */
  function publicBusy(state, now) {
    if (Array.isArray(state && state.busy)) return state.busy.slice();
    var today = todayISO(now);
    var mins = nowMin(now);
    function relevant(date, end) {
      if (date > today) return true;
      if (date < today) return false;
      return toMin(end) > mins; // ignora horários de hoje que já terminaram
    }
    var out = [];
    ((state && state.appointments) || []).forEach(function (a) {
      if (a.status !== 'cancelado' && relevant(a.date, a.end)) out.push({ date: a.date, start: a.start, end: a.end });
    });
    ((state && state.blocks) || []).forEach(function (b) {
      if (relevant(b.date, b.end)) out.push({ date: b.date, start: b.start, end: b.end });
    });
    return out;
  }

  /* ---------- WhatsApp ---------- */
  function buildWhatsAppLink(cfg, text) {
    cfg = normalizeConfig(cfg);
    return 'https://wa.me/' + digits(cfg.whatsapp) + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  return {
    DEFAULT_PIN: DEFAULT_PIN,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    SERVICES: SERVICES,
    DAY_NAMES: DAY_NAMES,
    DAY_SHORT: DAY_SHORT,
    MONTH_NAMES: MONTH_NAMES,
    STATUSES: STATUSES,
    clone: clone,
    pad2: pad2,
    capitalize: capitalize,
    digits: digits,
    money: money,
    canonPhone: canonPhone,
    formatPhone: formatPhone,
    toMin: toMin,
    fromMin: fromMin,
    toISO: toISO,
    fromISO: fromISO,
    isISO: isISO,
    addDays: addDays,
    nowInfo: nowInfo,
    nowParts: nowParts,
    todayISO: todayISO,
    nowMin: nowMin,
    formatDateLong: formatDateLong,
    formatDateShort: formatDateShort,
    formatDuration: formatDuration,
    normalizeConfig: normalizeConfig,
    validateConfig: validateConfig,
    mergeConfig: mergeConfig,
    validatePin: validatePin,
    publicConfig: publicConfig,
    getServices: getServices,
    getService: getService,
    isWorkday: isWorkday,
    intervalOverlap: intervalOverlap,
    getAvailableSlots: getAvailableSlots,
    dayStatus: dayStatus,
    nextAvailableSlot: nextAvailableSlot,
    newId: newId,
    newProtocol: newProtocol,
    createAppointment: createAppointment,
    isFutureAppointment: isFutureAppointment,
    cancelByClient: cancelByClient,
    setAppointmentStatus: setAppointmentStatus,
    findAppointments: findAppointments,
    createBlock: createBlock,
    removeBlock: removeBlock,
    publicBusy: publicBusy,
    buildWhatsAppLink: buildWhatsAppLink
  };
});

/* ============================================================
   Studio Bella Unhas — store.js
   Camada de dados: configuração, serviços, agenda e regras
   de disponibilidade. Persistência em localStorage.
   ============================================================ */
(function (global) {
  'use strict';

  var KEYS = {
    appointments: 'bella_appointments_v1',
    blocks: 'bella_blocks_v1',
    config: 'bella_config_v1'
  };

  var DAY_NAMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  var DAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  var MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  var DEFAULT_CONFIG = {
    studioName: 'Studio Bella Unhas',
    whatsapp: '5511999999999',
    instagram: '@studiobellaunhas',
    address: 'Rua das Flores, 123 — Centro, São Paulo/SP',
    pin: '1234',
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
  function todayISO() { return toISO(new Date()); }
  function addDays(iso, n) { var d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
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

  /* ---------- Persistência ---------- */
  function read(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      if (raw === null || raw === undefined) return clone(fallback);
      var parsed = JSON.parse(raw);
      return (parsed === null || parsed === undefined) ? clone(fallback) : parsed;
    } catch (e) {
      return clone(fallback);
    }
  }
  function write(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- Configuração ---------- */
  function getConfig() {
    var stored = read(KEYS.config, {});
    var cfg = {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) { cfg[k] = DEFAULT_CONFIG[k]; });
    if (stored && typeof stored === 'object') {
      Object.keys(DEFAULT_CONFIG).forEach(function (k) {
        if (stored[k] !== undefined && stored[k] !== null && stored[k] !== '') cfg[k] = stored[k];
      });
    }
    cfg.workdays = (Array.isArray(cfg.workdays) ? cfg.workdays : DEFAULT_CONFIG.workdays)
      .map(Number).filter(function (d, i, arr) { return d >= 0 && d <= 6 && arr.indexOf(d) === i; });
    if (!cfg.workdays.length) cfg.workdays = DEFAULT_CONFIG.workdays.slice();
    ['whatsapp', 'pin'].forEach(function (k) { cfg[k] = digits(cfg[k]); });
    cfg.slotStep = Number(cfg.slotStep) || 30;
    cfg.minNoticeMin = isNaN(Number(cfg.minNoticeMin)) ? DEFAULT_CONFIG.minNoticeMin : Number(cfg.minNoticeMin);
    ['openTime', 'closeTime', 'lunchStart', 'lunchEnd'].forEach(function (k) {
      cfg[k] = (typeof cfg[k] === 'string' && !isNaN(toMin(cfg[k]))) ? cfg[k].trim() : DEFAULT_CONFIG[k];
    });
    return cfg;
  }

  function saveConfig(patch) {
    var current = getConfig();
    var next = {};
    Object.keys(DEFAULT_CONFIG).forEach(function (k) { next[k] = (patch && patch[k] !== undefined) ? patch[k] : current[k]; });

    next.whatsapp = digits(next.whatsapp);
    if (next.whatsapp.length < 10 || next.whatsapp.length > 15) throw new Error('Informe o WhatsApp com DDI e DDD (ex.: 5511999999999).');
    next.pin = digits(next.pin);
    if (!/^\d{4,8}$/.test(next.pin)) throw new Error('O PIN deve ter de 4 a 8 números.');
    var open = toMin(next.openTime), close = toMin(next.closeTime);
    if (isNaN(open) || isNaN(close)) throw new Error('Horários de abertura e fechamento inválidos.');
    if (open >= close) throw new Error('O horário de abertura precisa ser anterior ao de fechamento.');
    var ls = toMin(next.lunchStart), le = toMin(next.lunchEnd);
    if (isNaN(ls) || isNaN(le)) throw new Error('Preencha o início e o fim do almoço (ou use o mesmo horário para desativar).');
    if (ls > le) throw new Error('O início do almoço precisa ser anterior ao fim.');
    if (ls < open || le > close) throw new Error('O horário de almoço precisa estar dentro do expediente.');
    next.workdays = (Array.isArray(next.workdays) ? next.workdays : []).map(Number).filter(function (d, i, arr) { return d >= 0 && d <= 6 && arr.indexOf(d) === i; });
    if (!next.workdays.length) throw new Error('Selecione pelo menos um dia de atendimento.');
    next.minNoticeMin = Number(next.minNoticeMin);
    if (isNaN(next.minNoticeMin) || next.minNoticeMin < 0 || next.minNoticeMin > 240) throw new Error('O aviso mínimo deve ficar entre 0 e 240 minutos.');
    next.slotStep = Number(next.slotStep) || 30;
    next.instagram = String(next.instagram || '').trim();
    next.address = String(next.address || '').trim();
    next.studioName = String(next.studioName || DEFAULT_CONFIG.studioName).trim();
    write(KEYS.config, next);
    return next;
  }

  function resetConfig() {
    write(KEYS.config, clone(DEFAULT_CONFIG));
    return getConfig();
  }

  /* ---------- Serviços ---------- */
  function getServices() { return clone(SERVICES); }
  function getService(id) {
    for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].id === id) return clone(SERVICES[i]);
    return null;
  }

  /* ---------- Agendamentos ---------- */
  function getAppointments() {
    var list = read(KEYS.appointments, []);
    return Array.isArray(list) ? list : [];
  }
  function saveAppointments(list) { return write(KEYS.appointments, list); }

  function intervalOverlap(aS, aE, bS, bE) { return aS < bE && aE > bS; }

  function getBlocks() {
    var list = read(KEYS.blocks, []);
    return Array.isArray(list) ? list : [];
  }
  function saveBlocks(list) { return write(KEYS.blocks, list); }

  function newId(prefix) { return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function newProtocol(existing) {
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var attempt = 0; attempt < 40; attempt++) {
      var code = '';
      for (var i = 0; i < 6; i++) code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
      code = 'BL-' + code;
      if (!existing.some(function (a) { return a.protocol === code; })) return code;
    }
    return 'BL-' + Date.now().toString(36).toUpperCase().slice(-6);
  }

  function isWorkday(dateISO, cfg) {
    cfg = cfg || getConfig();
    return cfg.workdays.indexOf(fromISO(dateISO).getDay()) !== -1;
  }

  /* Intervalos ocupados (agendamentos ativos + bloqueios) de um dia, em minutos */
  function getBusyIntervals(dateISO) {
    var busy = [];
    getAppointments().forEach(function (a) {
      if (a.date === dateISO && a.status !== 'cancelado') {
        busy.push({ start: toMin(a.start), end: toMin(a.end), type: 'appointment', ref: a });
      }
    });
    getBlocks().forEach(function (b) {
      if (b.date === dateISO) {
        busy.push({ start: toMin(b.start), end: toMin(b.end), type: 'block', ref: b });
      }
    });
    return busy;
  }

  /* Horários livres (HH:MM) para um serviço em um dia */
  function getAvailableSlots(dateISO, serviceId) {
    var service = getService(serviceId);
    if (!service || !isISO(dateISO)) return [];
    var cfg = getConfig();
    if (!isWorkday(dateISO, cfg)) return [];
    if (dateISO < todayISO()) return [];

    var open = toMin(cfg.openTime), close = toMin(cfg.closeTime);
    var lunchS = toMin(cfg.lunchStart), lunchE = toMin(cfg.lunchEnd);
    var step = cfg.slotStep || 30;
    var busy = getBusyIntervals(dateISO);
    var isToday = dateISO === todayISO();
    var minStart = isToday ? nowMin() + cfg.minNoticeMin : -1;
    var slots = [];

    for (var s = open; s + service.duration <= close; s += step) {
      var e = s + service.duration;
      if (isToday && s < minStart) continue;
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
  function dayStatus(dateISO, serviceId) {
    var today = todayISO();
    if (dateISO < today) return 'past';
    var cfg = getConfig();
    if (!isWorkday(dateISO, cfg)) return 'closed';
    if (dateISO === today && nowMin() + cfg.minNoticeMin >= toMin(cfg.closeTime)) return 'full';
    return getAvailableSlots(dateISO, serviceId).length ? 'free' : 'full';
  }

  /* Próximo horário livre a partir de uma data (busca em até N dias) */
  function nextAvailableSlot(serviceId, startISO, maxDays) {
    startISO = startISO || todayISO();
    maxDays = maxDays || 45;
    for (var i = 0; i < maxDays; i++) {
      var day = addDays(startISO, i);
      var slots = getAvailableSlots(day, serviceId);
      if (slots.length) return { date: day, time: slots[0] };
    }
    return null;
  }

  /* Cria um agendamento com validação completa. Lança Error com mensagem amigável. */
  function addAppointment(payload) {
    payload = payload || {};
    var service = getService(payload.serviceId);
    if (!service) throw new Error('Escolha um serviço válido.');
    if (!isISO(payload.date)) throw new Error('Escolha uma data válida.');
    if (!payload.start || isNaN(toMin(payload.start))) throw new Error('Escolha um horário disponível.');

    var name = String(payload.clientName || '').trim().replace(/\s+/g, ' ');
    if (name.length < 3) throw new Error('Informe seu nome completo.');
    if (name.length > 80) throw new Error('O nome pode ter no máximo 80 caracteres.');

    var phone = canonPhone(payload.clientPhone);
    if (phone.length !== 10 && phone.length !== 11) throw new Error('Informe um WhatsApp válido com DDD.');

    var email = String(payload.clientEmail || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Informe um e-mail válido ou deixe em branco.');
    if (email.length > 120) throw new Error('E-mail muito longo.');

    var notes = String(payload.notes || '').trim().slice(0, 240);

    if (payload.date < todayISO()) throw new Error('Não é possível agendar em datas passadas.');
    var cfg = getConfig();
    if (!isWorkday(payload.date, cfg)) throw new Error('O studio não atende nesse dia da semana.');

    var startMin = toMin(payload.start);
    var endStr = fromMin(startMin + service.duration);
    if (startMin + service.duration > toMin(cfg.closeTime)) throw new Error('Esse horário ultrapassa o fim do expediente.');

    var slots = getAvailableSlots(payload.date, service.id);
    if (slots.indexOf(payload.start) === -1) throw new Error('Ops! Esse horário acabou de ser reservado ou não está mais disponível. Escolha outro, por favor.');

    var all = getAppointments();
    var appointment = {
      id: newId('ag'),
      protocol: newProtocol(all),
      serviceId: service.id,
      serviceName: service.name,
      price: service.price,
      duration: service.duration,
      date: payload.date,
      start: payload.start,
      end: endStr,
      clientName: name,
      clientPhone: phone,
      clientEmail: email,
      notes: notes,
      status: 'agendado',
      createdAt: new Date().toISOString()
    };
    all.push(appointment);
    if (!saveAppointments(all)) throw new Error('Não foi possível salvar no navegador. Verifique se o armazenamento local está habilitado.');
    return appointment;
  }

  function cancelAppointment(id) {
    var all = getAppointments();
    var found = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) {
        if (all[i].status !== 'agendado') throw new Error('Apenas agendamentos em aberto podem ser cancelados.');
        all[i].status = 'cancelado';
        all[i].canceledAt = new Date().toISOString();
        found = all[i];
        break;
      }
    }
    if (!found) throw new Error('Agendamento não encontrado.');
    saveAppointments(all);
    return found;
  }

  function updateAppointmentStatus(id, status) {
    if (['agendado', 'concluido', 'cancelado'].indexOf(status) === -1) throw new Error('Status inválido.');
    var all = getAppointments();
    var found = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) {
        all[i].status = status;
        if (status === 'cancelado') all[i].canceledAt = new Date().toISOString();
        else delete all[i].canceledAt;
        found = all[i];
        break;
      }
    }
    if (!found) throw new Error('Agendamento não encontrado.');
    saveAppointments(all);
    return found;
  }

  /* Busca por código de atendimento ou WhatsApp (DDD + número) */
  function findAppointments(query) {
    var q = String(query || '').trim();
    if (!q) return [];
    var qu = q.toUpperCase();
    var qd = canonPhone(q);
    var list = getAppointments().filter(function (a) {
      if (a.protocol && a.protocol.toUpperCase() === qu) return true;
      if (qd.length >= 8) {
        var pd = canonPhone(a.clientPhone);
        if (pd === qd) return true;
        if (qd.length >= 9 && pd.slice(-qd.length) === qd) return true;
      }
      return false;
    });
    var today = todayISO();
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
  function addBlock(payload) {
    payload = payload || {};
    if (!isISO(payload.date)) throw new Error('Informe uma data válida para o bloqueio.');
    var s = toMin(payload.start), e = toMin(payload.end);
    if (isNaN(s) || isNaN(e)) throw new Error('Informe o início e o fim do bloqueio.');
    if (s >= e) throw new Error('O início do bloqueio precisa ser anterior ao fim.');
    if (payload.date < todayISO()) throw new Error('Não é possível bloquear uma data passada.');
    var all = getBlocks();
    var block = {
      id: newId('bl'),
      date: payload.date,
      start: fromMin(s),
      end: fromMin(e),
      reason: String(payload.reason || '').trim().slice(0, 60) || 'Indisponível',
      createdAt: new Date().toISOString()
    };
    all.push(block);
    saveBlocks(all);
    return block;
  }

  function removeBlock(id) {
    var all = getBlocks();
    var next = all.filter(function (b) { return b.id !== id; });
    if (next.length === all.length) throw new Error('Bloqueio não encontrado.');
    saveBlocks(next);
    return true;
  }

  /* ---------- WhatsApp ---------- */
  function buildWhatsAppLink(text) {
    var cfg = getConfig();
    return 'https://wa.me/' + digits(cfg.whatsapp) + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  /* Normaliza a data de hoje/agora para os testes (uso interno) */
  function _resetAll() {
    try {
      global.localStorage.removeItem(KEYS.appointments);
      global.localStorage.removeItem(KEYS.blocks);
      global.localStorage.removeItem(KEYS.config);
    } catch (e) { /* ignora */ }
  }

  global.Store = {
    KEYS: KEYS,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    SERVICES: SERVICES,
    DAY_NAMES: DAY_NAMES,
    DAY_SHORT: DAY_SHORT,
    MONTH_NAMES: MONTH_NAMES,
    getConfig: getConfig,
    saveConfig: saveConfig,
    resetConfig: resetConfig,
    getServices: getServices,
    getService: getService,
    getAppointments: getAppointments,
    saveAppointments: saveAppointments,
    addAppointment: addAppointment,
    cancelAppointment: cancelAppointment,
    updateAppointmentStatus: updateAppointmentStatus,
    findAppointments: findAppointments,
    getBlocks: getBlocks,
    addBlock: addBlock,
    removeBlock: removeBlock,
    getBusyIntervals: getBusyIntervals,
    getAvailableSlots: getAvailableSlots,
    dayStatus: dayStatus,
    nextAvailableSlot: nextAvailableSlot,
    isWorkday: isWorkday,
    buildWhatsAppLink: buildWhatsAppLink,
    toMin: toMin,
    fromMin: fromMin,
    toISO: toISO,
    fromISO: fromISO,
    isISO: isISO,
    todayISO: todayISO,
    addDays: addDays,
    formatDateLong: formatDateLong,
    formatDateShort: formatDateShort,
    formatDuration: formatDuration,
    money: money,
    digits: digits,
    canonPhone: canonPhone,
    formatPhone: formatPhone,
    pad2: pad2,
    capitalize: capitalize,
    _resetAll: _resetAll
  };
})(window);

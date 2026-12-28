/* ============================================================
   Studio Bella Unhas — app.js
   Interface do site: serviços, agendamento em 4 passos,
   calendário, horários, "Meus agendamentos".
   A agenda é compartilhada: os dados vêm da API /api/agenda.
   ============================================================ */
(function () {
  'use strict';

  var S = window.Store;

  /* ---------- Helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var STATUS_LABEL = { agendado: 'Agendado', concluido: 'Concluído', cancelado: 'Cancelado' };

  var ICONS = {
    polish: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="9" width="8" height="12" rx="2"/><path d="M10 9V6h4v3"/><rect x="9.5" y="2.2" width="5" height="3.8" rx="1.2"/><path d="M8 13h8"/></svg>',
    foot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 21c-2.4-1.8-3-4.6-2.4-7.6.5-2.6 1.3-5.3 3.6-6.2 2.1-.8 4 .6 4.7 2.8.6 1.9 1.9 3.2 2.8 4.8 1 1.8.5 4.1-1.2 5.4-2 1.6-5.3 1.9-7.5.8z"/><circle cx="16.6" cy="4.6" r="1.1"/><circle cx="19" cy="6.9" r="1"/><circle cx="20" cy="9.8" r=".8"/></svg>',
    combo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.5" cy="13.5" r="5.5"/><circle cx="15" cy="10.5" r="5.5"/><path d="M12 11.5l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="currentColor" stroke="none"/></svg>',
    gel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c4 4.8 6.5 8.1 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 11.1 8 7.8 12 3z"/><path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 0 1-14.3 4.9"/><path d="M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3.5v4h-4"/><path d="M5.5 20.5v-4h4"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3l2.2 6.8L20 12l-6.8 2.2L11 21l-2.2-6.8L2 12l6.8-2.2z"/><path d="M19 3v4M17 5h4" stroke-width="1.4"/></svg>',
    brush: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 3.5l6 6-8.2 8.2-6-6z"/><path d="M6.3 11.7L3 21l9.3-3.3"/><path d="M12.5 5.5l6 6"/></svg>'
  };
  function icon(name) { return ICONS[name] || ICONS.sparkle; }

  /* ---------- Toasts ---------- */
  function toast(message, type) {
    var box = $('#toasts');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' is-' + type : '');
    el.setAttribute('role', 'status');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s ease';
      el.style.opacity = '0';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, 4200);
  }

  /* ---------- Modais ---------- */
  var lastFocused = null;
  function openModal(id) {
    $$('.modal').forEach(function (m) { if (m.id !== id) m.hidden = true; });
    var modal = document.getElementById(id);
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('no-scroll');
    var focusable = modal.querySelector('input:not([type=hidden]), button, select, textarea, a[href]');
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
  }
  function closeModal(modal) {
    if (!modal) return;
    modal.hidden = true;
    if (!$$('.modal').some(function (m) { return !m.hidden; })) document.body.classList.remove('no-scroll');
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }
  function closeAllModals() { $$('.modal').forEach(function (m) { m.hidden = true; }); document.body.classList.remove('no-scroll'); }

  /* ---------- Estado do agendamento ---------- */
  var state = {
    step: 1,
    serviceId: null,
    date: null,
    time: null,
    calMonth: null,
    lastAppointment: null,
    submitting: false
  };
  var myResults = {};
  var readyPromise = null;

  var refs = {};

  function cacheRefs() {
    refs = {
      header: $('#site-header'),
      nav: $('#nav-principal'),
      navToggle: $('#nav-toggle'),
      servicesGrid: $('#lista-servicos'),
      heroNext: $('#hero-proxima'),
      booking: $('#agendamento'),
      bookingCard: $('.booking-card'),
      stepper: $('#stepper'),
      panels: $$('.step-panel'),
      serviceOptions: $('#opcoes-servico'),
      calPrev: $('#cal-prev'),
      calNext: $('#cal-next'),
      calMes: $('#cal-mes'),
      calDias: $('#cal-dias'),
      horariosData: $('#horarios-data'),
      listaHorarios: $('#lista-horarios'),
      avisoHorarios: $('#aviso-horarios'),
      formCliente: $('#form-cliente'),
      cliNome: $('#cli-nome'),
      cliWhats: $('#cli-whats'),
      cliEmail: $('#cli-email'),
      cliObs: $('#cli-obs'),
      cliConsent: $('#cli-consent'),
      erroNome: $('#erro-nome'),
      erroWhats: $('#erro-whats'),
      erroEmail: $('#erro-email'),
      erroConsent: $('#erro-consent'),
      btnVoltar: $('#btn-voltar'),
      btnContinuar: $('#btn-continuar'),
      stepNav: $('#step-nav'),
      sucessoTexto: $('#sucesso-texto'),
      sucessoDetalhes: $('#sucesso-detalhes'),
      btnWhatsConfirmar: $('#btn-whats-confirmar'),
      btnNovo: $('#btn-novo-agendamento'),
      resumo: $('#resumo-conteudo'),
      btnAbrirMeus: $('#btn-abrir-meus'),
      modalMeus: $('#modal-meus'),
      formBuscarMeus: $('#form-buscar-meus'),
      buscaMeus: $('#busca-meus'),
      resultadoMeus: $('#resultado-meus'),
      modalAdmin: $('#modal-admin'),
      btnAdmin: $('#btn-admin'),
      mobileCta: $('#mobile-cta'),
      btnMobileMeus: $('#btn-mobile-meus')
    };
  }

  /* ---------- Render: vitrine de serviços ---------- */
  function renderServices() {
    if (!refs.servicesGrid) return;
    refs.servicesGrid.innerHTML = S.getServices().map(function (s) {
      return '<article class="service-card">' +
        (s.popular ? '<span class="service-tag">Mais pedido</span>' : '') +
        '<div class="service-icon" aria-hidden="true">' + icon(s.icon) + '</div>' +
        '<h3>' + esc(s.name) + '</h3>' +
        '<p>' + esc(s.desc) + '</p>' +
        '<div class="service-meta">' +
          '<span class="service-price">' + S.money(s.price) + '</span>' +
          '<span class="service-time">◷ ' + esc(S.formatDuration(s.duration)) + '</span>' +
        '</div>' +
        '<button type="button" class="btn btn-outline btn-sm" data-agendar="' + esc(s.id) + '">Agendar este serviço</button>' +
      '</article>';
    }).join('');
  }

  /* ---------- Render: opções do passo 1 ---------- */
  function renderServiceOptions() {
    if (!refs.serviceOptions) return;
    refs.serviceOptions.innerHTML = S.getServices().map(function (s) {
      var checked = state.serviceId === s.id ? ' checked' : '';
      return '<label class="service-option">' +
        '<input type="radio" name="servico" value="' + esc(s.id) + '"' + checked + '>' +
        '<span class="opt-icon" aria-hidden="true">' + icon(s.icon) + '</span>' +
        '<span class="opt-body">' +
          '<span class="opt-name">' + esc(s.name) + '</span>' +
          '<span class="opt-info"><strong>' + S.money(s.price) + '</strong> · ' + esc(S.formatDuration(s.duration)) + '</span>' +
        '</span>' +
        '<span class="opt-check" aria-hidden="true"></span>' +
      '</label>';
    }).join('');
  }

  /* ---------- Calendário ---------- */
  function monthIndex(d) { return d.getFullYear() * 12 + d.getMonth(); }

  /* Mês atual no fuso do studio (não no fuso do aparelho da cliente) */
  function currentMonthDate() {
    var today = S.fromISO(S.todayISO());
    return new Date(today.getFullYear(), today.getMonth(), 1);
  }

  function renderCalendar() {
    if (!refs.calDias) return;
    if (!state.calMonth) state.calMonth = currentMonthDate();
    var y = state.calMonth.getFullYear(), m = state.calMonth.getMonth();
    var thisMonth = currentMonthDate();
    refs.calMes.textContent = S.capitalize(S.MONTH_NAMES[m]) + ' de ' + y;
    refs.calPrev.disabled = monthIndex(state.calMonth) <= monthIndex(thisMonth);
    refs.calNext.disabled = monthIndex(state.calMonth) >= monthIndex(new Date(thisMonth.getFullYear(), thisMonth.getMonth() + 8, 1));

    var html = '';
    var firstDay = new Date(y, m, 1).getDay();
    var total = new Date(y, m + 1, 0).getDate();
    for (var e = 0; e < firstDay; e++) html += '<span class="cal-day is-empty" aria-hidden="true"></span>';

    var today = S.todayISO();
    for (var d = 1; d <= total; d++) {
      var iso = y + '-' + S.pad2(m + 1) + '-' + S.pad2(d);
      var status = state.serviceId ? S.dayStatus(iso, state.serviceId) : (iso < today ? 'past' : 'free');
      var cls = 'cal-day';
      var disabled = false;
      var title = '';
      if (status === 'past') { disabled = true; cls += ' is-closed'; title = 'Data passada'; }
      else if (status === 'closed') { disabled = true; cls += ' is-closed'; title = 'Fechado neste dia'; }
      else if (status === 'full') { disabled = true; cls += ' is-full'; title = 'Sem horários livres para este serviço'; }
      else { title = 'Horários livres'; }
      if (iso === today) cls += ' is-today';
      if (iso === state.date) cls += ' is-selected';
      html += '<button type="button" class="' + cls + '" data-date="' + iso + '"' + (disabled ? ' disabled' : '') +
        ' aria-label="' + d + ' de ' + S.MONTH_NAMES[m] + (disabled ? ' — indisponível' : ' — disponível') + '"' +
        ' aria-pressed="' + (iso === state.date ? 'true' : 'false') + '" title="' + esc(title) + '">' + d + '</button>';
    }
    refs.calDias.innerHTML = html;
  }

  /* ---------- Horários ---------- */
  function renderSlots() {
    if (!refs.listaHorarios) return;
    var slots = [];
    if (state.date && state.serviceId) slots = S.getAvailableSlots(state.date, state.serviceId);

    refs.horariosData.textContent = state.date ? '· ' + S.capitalize(S.formatDateLong(state.date)) : '';

    if (!state.date) {
      refs.listaHorarios.innerHTML = '';
      refs.avisoHorarios.hidden = false;
      refs.avisoHorarios.textContent = 'Escolha um dia no calendário para ver os horários livres.';
      return;
    }
    if (!S.isLoaded()) {
      refs.listaHorarios.innerHTML = '';
      refs.avisoHorarios.hidden = false;
      if (S.hasError()) {
        refs.avisoHorarios.innerHTML = esc(S.errorMessage() || 'Não foi possível carregar a agenda.') +
          ' <button type="button" class="link-btn" data-recarregar-agenda>Tentar novamente</button>';
      } else {
        refs.avisoHorarios.textContent = 'Carregando horários…';
      }
      return;
    }
    if (!slots.length) {
      refs.listaHorarios.innerHTML = '';
      refs.avisoHorarios.hidden = false;
      refs.avisoHorarios.textContent = 'Não há horários livres nesse dia para este serviço. Tente outra data.';
      return;
    }
    refs.avisoHorarios.hidden = true;
    refs.listaHorarios.innerHTML = slots.map(function (t) {
      return '<button type="button" class="slot' + (state.time === t ? ' is-selected' : '') + '" data-time="' + t +
        '" aria-pressed="' + (state.time === t ? 'true' : 'false') + '">' + t + '</button>';
    }).join('');
  }

  /* ---------- Resumo lateral ---------- */
  function updateSummary() {
    if (!refs.resumo) return;
    var service = state.serviceId ? S.getService(state.serviceId) : null;
    if (!service) {
      refs.resumo.innerHTML = '<p class="summary-empty">Escolha um serviço para começar. O resumo aparece aqui em tempo real.</p>';
      return;
    }
    var dataTxt = state.date ? S.formatDateShort(state.date) + ' (' + S.DAY_SHORT[S.fromISO(state.date).getDay()] + ')' : 'A escolher';
    var horaTxt = state.time ? state.time + ' – ' + S.fromMin(S.toMin(state.time) + service.duration) : 'A escolher';
    refs.resumo.innerHTML =
      '<div class="summary-list">' +
        '<div class="summary-item"><span>Serviço</span><strong>' + esc(service.name) + '</strong></div>' +
        '<div class="summary-item"><span>Data</span><strong>' + esc(dataTxt) + '</strong></div>' +
        '<div class="summary-item"><span>Horário</span><strong>' + esc(horaTxt) + '</strong></div>' +
        '<div class="summary-item"><span>Duração</span><strong>' + esc(S.formatDuration(service.duration)) + '</strong></div>' +
      '</div>' +
      '<div class="summary-total"><span>Total</span><strong>' + S.money(service.price) + '</strong></div>' +
      (state.step === 4
        ? '<p class="summary-edit is-confirmed">Agendamento confirmado ✓' + (state.lastAppointment ? ' — código ' + esc(state.lastAppointment.protocol) + '.' : '.') + '</p>'
        : '<p class="summary-edit">O horário fica reservado para você assim que você confirmar.</p>');
  }

  /* ---------- Navegação entre passos ---------- */
  function updateNav() {
    var canContinue = false;
    if (state.step === 1) canContinue = !!state.serviceId;
    else if (state.step === 2) canContinue = !!(state.date && state.time);
    else if (state.step === 3) canContinue = true;

    refs.btnVoltar.hidden = state.step === 1 || state.step === 4;
    refs.stepNav.classList.toggle('is-hidden', state.step === 4);
    refs.btnContinuar.disabled = !canContinue || !!state.submitting;
    refs.btnContinuar.textContent = state.submitting ? 'Confirmando…' : (state.step === 3 ? 'Confirmar agendamento' : 'Continuar →');
  }

  function setStep(n, opts) {
    state.step = n;
    $$('.step', refs.stepper).forEach(function (li) {
      var s = +li.getAttribute('data-step');
      li.classList.toggle('is-active', s === n);
      li.classList.toggle('is-done', s < n);
      if (s === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    refs.panels.forEach(function (p) {
      p.hidden = +p.getAttribute('data-panel') !== n;
    });
    updateNav();
    updateSummary();
    if (!opts || !opts.silent) {
      var rect = refs.bookingCard.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight * 0.5) {
        refs.bookingCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  function selectService(id, opts) {
    if (!S.getService(id)) return;
    var changed = state.serviceId !== id;
    state.serviceId = id;
    if (changed) { state.date = null; state.time = null; }
    state.calMonth = currentMonthDate();
    $$('input[name="servico"]', refs.serviceOptions).forEach(function (r) { r.checked = r.value === id; });
    renderCalendar();
    renderSlots();
    updateSummary();
    updateNav();
    if (!opts || !opts.silent) {
      if (state.step === 1) setStep(2);
      else if (state.step > 2 && !state.time) setStep(2);
    }
  }

  /* ---------- Passo 3: validação ---------- */
  function maskPhoneInput(v) {
    var d = S.digits(v).slice(0, 11);
    if (!d.length) return '';
    if (d.length <= 2) return '(' + d;
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }

  function setFieldError(input, el, msg) {
    if (el) el.textContent = msg || '';
    if (input) input.classList.toggle('is-invalid', !!msg);
  }

  function validateClient() {
    var ok = true;
    var nome = refs.cliNome.value.trim();
    if (nome.length < 3) { setFieldError(refs.cliNome, refs.erroNome, 'Informe seu nome completo (mínimo 3 letras).'); ok = false; }
    else setFieldError(refs.cliNome, refs.erroNome, '');

    var phone = S.canonPhone(refs.cliWhats.value);
    if (phone.length !== 10 && phone.length !== 11) { setFieldError(refs.cliWhats, refs.erroWhats, 'Informe um WhatsApp válido com DDD.'); ok = false; }
    else setFieldError(refs.cliWhats, refs.erroWhats, '');

    var email = refs.cliEmail.value.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setFieldError(refs.cliEmail, refs.erroEmail, 'E-mail inválido. Confira ou deixe em branco.'); ok = false; }
    else setFieldError(refs.cliEmail, refs.erroEmail, '');

    if (!refs.cliConsent.checked) { setFieldError(null, refs.erroConsent, 'É necessário autorizar o contato para confirmar o agendamento.'); ok = false; }
    else setFieldError(null, refs.erroConsent, '');

    return ok;
  }

  /* ---------- Confirmação ---------- */
  function confirmationMessage(a) {
    return 'Olá! Acabei de agendar pelo site do Studio Bella Unhas.\n' +
      'Código: ' + a.protocol + '\n' +
      'Serviço: ' + a.serviceName + '\n' +
      'Data: ' + S.formatDateLong(a.date) + '\n' +
      'Horário: ' + a.start + ' às ' + a.end + '\n' +
      'Valor: ' + S.money(a.price) + '\n' +
      'Nome: ' + a.clientName;
  }

  function renderSuccess(a) {
    refs.sucessoTexto.innerHTML = 'Pronto, <strong>' + esc(a.clientName.split(' ')[0]) + '</strong>! Seu horário está reservado. Guarde o código abaixo para consultar ou cancelar quando quiser.';
    refs.sucessoDetalhes.innerHTML =
      '<div class="success-row"><span>Código de atendimento</span><strong class="protocol">' + esc(a.protocol) + '</strong></div>' +
      '<div class="success-row"><span>Serviço</span><strong>' + esc(a.serviceName) + '</strong></div>' +
      '<div class="success-row"><span>Data</span><strong>' + esc(S.capitalize(S.formatDateLong(a.date))) + '</strong></div>' +
      '<div class="success-row"><span>Horário</span><strong>' + esc(a.start + ' às ' + a.end) + '</strong></div>' +
      '<div class="success-row"><span>Duração</span><strong>' + esc(S.formatDuration(a.duration)) + '</strong></div>' +
      '<div class="success-row"><span>Total</span><strong>' + S.money(a.price) + '</strong></div>' +
      '<div class="success-row"><span>WhatsApp</span><strong>' + esc(S.formatPhone(a.clientPhone)) + '</strong></div>';
    if (S.hasRealWhatsApp()) {
      refs.btnWhatsConfirmar.hidden = false;
      refs.btnWhatsConfirmar.href = S.buildWhatsAppLink(confirmationMessage(a));
    } else {
      // Sem número real configurado, não envia a cliente para um WhatsApp de exemplo
      refs.btnWhatsConfirmar.hidden = true;
      refs.btnWhatsConfirmar.removeAttribute('href');
    }
  }

  async function submitBooking() {
    if (state.submitting) return;
    state.submitting = true;
    updateNav();
    try {
      var appt = await S.book({
        serviceId: state.serviceId,
        date: state.date,
        start: state.time,
        clientName: refs.cliNome.value,
        clientPhone: refs.cliWhats.value,
        clientEmail: refs.cliEmail.value,
        notes: refs.cliObs.value
      });
      state.lastAppointment = appt;
      renderSuccess(appt);
      refs.formCliente.reset();
      [refs.erroNome, refs.erroWhats, refs.erroEmail, refs.erroConsent].forEach(function (e) { if (e) e.textContent = ''; });
      [refs.cliNome, refs.cliWhats, refs.cliEmail, refs.cliObs].forEach(function (i) { i.classList.remove('is-invalid'); });
      state.submitting = false;
      setStep(4);
      toast('Agendamento confirmado! Código ' + appt.protocol, 'success');
      // mantém data/horário no resumo (a seleção só é limpa em "Fazer outro agendamento")
      renderCalendar();
      renderSlots();
      updateSummary();
      updateHeroNext();
    } catch (err) {
      state.submitting = false;
      toast(err.message, 'error');
      if (err.code === 'SLOT_TAKEN' || /horário/i.test(err.message)) {
        await S.load({ silent: true });
        state.time = null;
        renderCalendar();
        renderSlots();
        updateSummary();
        setStep(2);
      }
      updateNav();
    }
  }

  function resetBooking() {
    state.serviceId = null;
    state.date = null;
    state.time = null;
    state.calMonth = currentMonthDate();
    refs.formCliente.reset();
    [refs.erroNome, refs.erroWhats, refs.erroEmail, refs.erroConsent].forEach(function (e) { if (e) e.textContent = ''; });
    [refs.cliNome, refs.cliWhats, refs.cliEmail, refs.cliObs].forEach(function (i) { i.classList.remove('is-invalid'); });
    renderServiceOptions();
    renderCalendar();
    renderSlots();
    updateSummary();
    setStep(1);
  }

  /* ---------- Hero: próximo horário livre ---------- */
  function updateHeroNext() {
    if (!refs.heroNext) return;
    if (!S.isLoaded()) {
      refs.heroNext.textContent = S.hasError() ? 'Consulte a agenda pelo site publicado' : 'Consultando agenda…';
      return;
    }
    var next = S.nextAvailableSlot('manicure-classica', S.todayISO(), 45);
    if (!next) { refs.heroNext.textContent = 'Fale com o studio para verificar a agenda'; return; }
    var d = S.fromISO(next.date);
    var label = S.DAY_SHORT[d.getDay()] + ', ' + S.pad2(d.getDate()) + '/' + S.pad2(d.getMonth() + 1) + ' às ' + next.time;
    if (next.date === S.todayISO()) label = 'Hoje às ' + next.time;
    refs.heroNext.textContent = label;
  }

  /* ---------- Meus agendamentos ---------- */
  function myCardHtml(a) {
    var actions = '';
    if (a.status === 'agendado') {
      actions += '<button type="button" class="btn btn-danger-soft btn-sm" data-cancelar="' + esc(a.id) + '">Cancelar agendamento</button>';
    }
    if (a.status !== 'cancelado' && S.hasRealWhatsApp()) {
      var msg = 'Olá! Gostaria de falar sobre meu agendamento ' + a.protocol + ' (' + a.serviceName + ', ' + S.formatDateShort(a.date) + ' às ' + a.start + ').';
      actions += '<a class="btn btn-whats btn-sm" target="_blank" rel="noopener" href="' + esc(S.buildWhatsAppLink(msg)) + '">Falar no WhatsApp</a>';
    }
    return '<div class="my-card' + (a.status === 'cancelado' ? ' is-canceled' : '') + '" data-appt="' + esc(a.id) + '">' +
      '<div class="my-card-top">' +
        '<div><h4>' + esc(a.serviceName) + '</h4><span class="my-card-protocol">Código ' + esc(a.protocol) + '</span></div>' +
        '<span class="badge badge-' + esc(a.status) + '">' + esc(STATUS_LABEL[a.status] || a.status) + '</span>' +
      '</div>' +
      '<div class="my-card-info">' +
        '<span><strong>Quando:</strong> ' + esc(S.capitalize(S.formatDateLong(a.date))) + '</span>' +
        '<span><strong>Horário:</strong> ' + esc(a.start + ' – ' + a.end) + '</span>' +
        '<span><strong>Valor:</strong> ' + S.money(a.price) + '</span>' +
      '</div>' +
      (actions ? '<div class="my-card-actions">' + actions + '</div>' : '') +
    '</div>';
  }

  async function renderMyResults(query) {
    myResults = {};
    refs.resultadoMeus.innerHTML = '<div class="empty-state">Buscando agendamentos…</div>';
    try {
      var list = await S.find(query);
      if (!list.length) {
        refs.resultadoMeus.innerHTML = '<div class="empty-state"><strong>Nenhum agendamento encontrado</strong>Confira o WhatsApp (com DDD) ou o código informado e tente novamente.</div>';
        return list;
      }
      list.forEach(function (a) { myResults[a.id] = a; });
      refs.resultadoMeus.innerHTML = list.map(myCardHtml).join('');
      return list;
    } catch (err) {
      refs.resultadoMeus.innerHTML = '<div class="empty-state"><strong>Não foi possível buscar agora</strong>' + esc(err.message) + '</div>';
      return [];
    }
  }

  function openMyAppointments() {
    openModal('modal-meus');
    refs.buscaMeus.value = '';
    refs.resultadoMeus.innerHTML = '';
    if (state.lastAppointment) refs.buscaMeus.value = S.formatPhone(state.lastAppointment.clientPhone);
  }

  /* ---------- Configuração refletida no site ---------- */
  function describeHours(cfg) {
    var days = cfg.workdays.slice().sort(function (a, b) { return a - b; });
    var isTueSat = days.join(',') === '2,3,4,5,6';
    var dias = isTueSat ? 'Terça a sábado' : days.map(function (d) { return S.DAY_SHORT[d]; }).join(', ');
    var txt = dias + ' · ' + cfg.openTime + ' às ' + cfg.closeTime;
    if (cfg.lunchEnd !== cfg.lunchStart) txt += ' (pausa ' + cfg.lunchStart + '–' + cfg.lunchEnd + ')';
    return txt;
  }

  function applyConfigToSite() {
    var cfg = S.getConfig();
    var msg = 'Olá! Vim pelo site do Studio Bella Unhas e gostaria de mais informações.';
    var hasWa = S.hasRealWhatsApp();

    // WhatsApp: só vira link quando o número real foi configurado no painel
    $$('[data-whatsapp-link]').forEach(function (el) {
      var hideWhenUnset = el.classList.contains('whats-float') || el.classList.contains('btn-whats');
      if (hasWa) {
        el.href = S.buildWhatsAppLink(msg);
        if (hideWhenUnset) el.hidden = false;
      } else {
        el.removeAttribute('href');
        if (hideWhenUnset) el.hidden = true;
      }
    });
    $$('[data-whatsapp-texto]').forEach(function (el) {
      if (el.classList.contains('btn')) return; // botões mantêm o próprio rótulo
      el.textContent = hasWa ? S.formatPhone(cfg.whatsapp) : 'Em breve';
    });

    // Instagram: só vira link quando o perfil real foi configurado
    var insta = String(cfg.instagram || '').trim();
    var hasInsta = S.hasRealInstagram();
    $$('[data-instagram-link]').forEach(function (el) {
      var isCta = el.hasAttribute('data-instagram-cta');
      if (hasInsta) {
        el.href = 'https://instagram.com/' + insta.replace(/^@/, '');
        if (isCta) el.hidden = false;
        else el.textContent = insta.charAt(0) === '@' ? insta : '@' + insta;
      } else {
        el.removeAttribute('href');
        if (isCta) el.hidden = true;
        else el.textContent = 'Em breve';
      }
    });

    // Endereço: mostra "Em breve" enquanto estiver o endereço de exemplo
    $$('[data-endereco]').forEach(function (el) {
      el.textContent = S.hasRealAddress() ? cfg.address : 'Em breve';
    });
    $$('[data-horarios]').forEach(function (el) { el.textContent = describeHours(cfg); });
    var ano = $('#ano-atual');
    if (ano) ano.textContent = new Date().getFullYear();
    updateHeroNext();
  }

  /* ---------- Sincronização das telas com a agenda pública ---------- */
  function syncPublicViews(opts) {
    opts = opts || {};
    applyConfigToSite();
    if (state.step === 4) return;
    var lostTime = false;
    if (state.serviceId && state.date) {
      var slots = S.getAvailableSlots(state.date, state.serviceId);
      if (state.time && slots.indexOf(state.time) === -1) {
        state.time = null;
        lostTime = true;
      }
    }
    if (state.serviceId) {
      renderCalendar();
      renderSlots();
      updateSummary();
      updateNav();
    }
    if (lostTime && opts.warnIfLost && state.step === 3 && !state.submitting) {
      toast('Ops! Esse horário acabou de ser reservado. Escolha outro, por favor.', 'error');
      setStep(2);
    }
  }

  function refresh(opts) {
    if (opts && opts.local) {
      // O Store já recebeu o snapshot público atualizado junto com a resposta do painel
      syncPublicViews({ warnIfLost: true });
      return Promise.resolve(true);
    }
    return S.load({ silent: true }).then(function (ok) {
      syncPublicViews({ warnIfLost: ok });
      return ok;
    });
  }

  /* ---------- Header / navegação ---------- */
  function initNav() {
    function onScroll() {
      if (refs.header) refs.header.classList.toggle('is-scrolled', window.scrollY > 8);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    function closeNav() {
      refs.nav.classList.remove('is-open');
      refs.navToggle.setAttribute('aria-expanded', 'false');
      refs.navToggle.setAttribute('aria-label', 'Abrir menu');
    }
    refs.navToggle.addEventListener('click', function () {
      var open = refs.nav.classList.toggle('is-open');
      refs.navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      refs.navToggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
    $$('a', refs.nav).forEach(function (a) { a.addEventListener('click', closeNav); });
    document.addEventListener('click', function (ev) {
      if (!refs.nav.classList.contains('is-open')) return;
      if (!refs.nav.contains(ev.target) && !refs.navToggle.contains(ev.target)) closeNav();
    });

    // scrollspy
    var links = $$('a[href^="#"]', refs.nav);
    var sections = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
    if ('IntersectionObserver' in window && sections.length) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          links.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id); });
        });
      }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
      sections.forEach(function (s) { obs.observe(s); });
    }
  }

  /* Barra fixa de agendamento no celular: some quando a seção de agendamento está na tela */
  function initMobileCta() {
    if (!refs.mobileCta || !refs.booking) return;
    if (!('IntersectionObserver' in window)) return;
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        refs.mobileCta.classList.toggle('is-hidden', entry.isIntersecting);
      });
    }, { threshold: 0.12 });
    obs.observe(refs.booking);
  }

  /* ---------- Eventos ---------- */
  function bindEvents() {
    // Modais: fechar por overlay, botão × e Esc
    document.addEventListener('click', function (ev) {
      var closer = ev.target.closest('[data-fechar-modal]');
      if (closer) {
        var m = closer.closest('.modal');
        if (m) closeModal(m);
      }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        var open = $$('.modal').filter(function (m) { return !m.hidden; });
        if (open.length) closeModal(open[open.length - 1]);
      }
    });

    // Vitrine → agendar serviço
    refs.servicesGrid.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-agendar]');
      if (!btn) return;
      var id = btn.getAttribute('data-agendar');
      state.step = 1;
      selectService(id, { silent: true });
      setStep(2);
    });

    // Passo 1: escolha do serviço
    refs.serviceOptions.addEventListener('change', function (ev) {
      if (ev.target && ev.target.name === 'servico') {
        selectService(ev.target.value);
      }
    });

    // Passo 2: calendário
    refs.calPrev.addEventListener('click', function () {
      state.calMonth = new Date(state.calMonth.getFullYear(), state.calMonth.getMonth() - 1, 1);
      renderCalendar();
    });
    refs.calNext.addEventListener('click', function () {
      state.calMonth = new Date(state.calMonth.getFullYear(), state.calMonth.getMonth() + 1, 1);
      renderCalendar();
    });
    refs.calDias.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-date]');
      if (!btn || btn.disabled) return;
      var iso = btn.getAttribute('data-date');
      if (state.date !== iso) state.time = null;
      state.date = iso;
      renderCalendar();
      renderSlots();
      updateSummary();
      updateNav();
    });

    // Passo 2: horários
    refs.listaHorarios.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.slot[data-time]');
      if (!btn) return;
      state.time = btn.getAttribute('data-time');
      renderSlots();
      updateSummary();
      updateNav();
    });

    // Aviso de conexão: tentar novamente
    refs.avisoHorarios.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-recarregar-agenda]')) return;
      refs.avisoHorarios.textContent = 'Carregando horários…';
      S.load({ throwOnError: false }).then(function (ok) {
        syncPublicViews();
        if (!ok) toast(S.errorMessage() || 'Não foi possível carregar a agenda.', 'error');
      });
    });

    // Passo 3: máscara de WhatsApp
    refs.cliWhats.addEventListener('input', function () {
      var pos = refs.cliWhats.selectionStart;
      var before = refs.cliWhats.value.length;
      var masked = maskPhoneInput(refs.cliWhats.value);
      refs.cliWhats.value = masked;
      if (pos !== null) {
        var diff = masked.length - before;
        try { refs.cliWhats.setSelectionRange(pos + diff, pos + diff); } catch (e) { /* ignora */ }
      }
      if (refs.erroWhats.textContent) setFieldError(refs.cliWhats, refs.erroWhats, '');
    });
    refs.cliNome.addEventListener('input', function () { if (refs.erroNome.textContent) setFieldError(refs.cliNome, refs.erroNome, ''); });
    refs.cliEmail.addEventListener('input', function () { if (refs.erroEmail.textContent) setFieldError(refs.cliEmail, refs.erroEmail, ''); });
    refs.cliConsent.addEventListener('change', function () { if (refs.cliConsent.checked) setFieldError(null, refs.erroConsent, ''); });
    refs.formCliente.addEventListener('submit', function (ev) { ev.preventDefault(); });

    // Navegação do wizard
    refs.btnVoltar.addEventListener('click', function () {
      if (state.step === 4) return;
      setStep(Math.max(1, state.step - 1));
    });
    refs.btnContinuar.addEventListener('click', function () {
      if (state.step === 1) {
        if (state.serviceId) setStep(2);
      } else if (state.step === 2) {
        if (state.date && state.time) setStep(3);
        else toast('Escolha o dia e o horário para continuar.', 'error');
      } else if (state.step === 3) {
        if (validateClient()) submitBooking();
        else toast('Confira os campos destacados para continuar.', 'error');
      }
    });

    refs.btnNovo.addEventListener('click', function () {
      resetBooking();
    });

    // Meus agendamentos
    refs.btnAbrirMeus.addEventListener('click', openMyAppointments);
    refs.formBuscarMeus.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var q = refs.buscaMeus.value.trim();
      if (!q) { refs.resultadoMeus.innerHTML = '<div class="empty-state">Digite seu WhatsApp ou código para buscar.</div>'; return; }
      renderMyResults(q);
    });
    refs.resultadoMeus.addEventListener('click', async function (ev) {
      var cancelBtn = ev.target.closest('[data-cancelar]');
      if (!cancelBtn || cancelBtn.disabled) return;
      var id = cancelBtn.getAttribute('data-cancelar');
      var appt = myResults[id];
      if (!appt) return;
      var ok = window.confirm('Cancelar o agendamento ' + appt.protocol + ' de ' + appt.serviceName + ' em ' + S.formatDateShort(appt.date) + ' às ' + appt.start + '?\n\nO horário será liberado para outras clientes.');
      if (!ok) return;
      cancelBtn.disabled = true;
      cancelBtn.textContent = 'Cancelando…';
      try {
        await S.cancel(id, appt.protocol);
        toast('Agendamento cancelado. O horário foi liberado.', 'success');
        await renderMyResults(refs.buscaMeus.value.trim());
        if (state.serviceId) { renderCalendar(); renderSlots(); updateNav(); }
        updateHeroNext();
      } catch (err) {
        toast(err.message, 'error');
        await S.load({ silent: true });
        await renderMyResults(refs.buscaMeus.value.trim());
        if (state.serviceId) { renderCalendar(); renderSlots(); updateNav(); }
        updateHeroNext();
      }
    });

    // Admin
    refs.btnAdmin.addEventListener('click', function () {
      if (window.Admin && typeof window.Admin.open === 'function') window.Admin.open();
    });

    if (refs.btnMobileMeus) refs.btnMobileMeus.addEventListener('click', openMyAppointments);

    // Se o usuário voltar para a aba depois de um tempo, atualiza a agenda
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        S.load({ silent: true }).then(function (ok) {
          if (ok) syncPublicViews();
          else applyConfigToSite();
        });
      }
    });
  }

  /* ---------- Init ---------- */
  function startPolling() {
    // Mantém o site atualizado quando outra pessoa agenda em outro aparelho
    setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (state.submitting) return;
      S.load({ silent: true }).then(function (ok) {
        if (ok) syncPublicViews({ warnIfLost: true });
      });
    }, 30000);
  }

  function init() {
    cacheRefs();
    state.calMonth = currentMonthDate();
    renderServices();
    renderServiceOptions();
    renderCalendar();
    renderSlots();
    updateSummary();
    setStep(1, { silent: true });
    applyConfigToSite();
    initNav();
    initMobileCta();
    bindEvents();
    startPolling();
    readyPromise = S.load().then(function (ok) {
      syncPublicViews();
      if (!ok) toast(S.errorMessage() || 'Não foi possível carregar a agenda agora.', 'error');
      return ok;
    });
    window.App._ready = readyPromise;
  }

  /* Interface para o painel admin e testes */
  window.App = {
    toast: toast,
    esc: esc,
    openModal: openModal,
    closeModal: closeModal,
    closeAllModals: closeAllModals,
    /** Reaplica configuração e atualiza as telas após mudanças no painel admin */
    refresh: refresh,
    /** Estado atual (para testes/depuração) */
    _state: state,
    _ready: null
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

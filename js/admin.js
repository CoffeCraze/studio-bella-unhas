/* ============================================================
   Studio Bella Unhas — admin.js
   Área da profissional: login por PIN, agenda do dia,
   próximos 7 dias, bloqueios de horário e configurações.
   ============================================================ */
(function () {
  'use strict';

  var S = window.Store;
  var App = window.App;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var esc = App.esc;

  var authenticated = false;
  var refs = {};

  var STATUS_LABEL = { agendado: 'Agendado', concluido: 'Concluído', cancelado: 'Cancelado' };

  function cache() {
    refs = {
      modal: $('#modal-admin'),
      login: $('#admin-login'),
      pin: $('#admin-pin'),
      erroPin: $('#erro-pin'),
      app: $('#admin-app'),
      kpis: $('#admin-kpis'),
      tabs: $$('.admin-tab', $('#modal-admin')),
      panels: $$('[data-tabpanel]', $('#modal-admin')),
      sair: $('#admin-sair'),
      admData: $('#adm-data'),
      admHoje: $('#adm-hoje'),
      admAgenda: $('#adm-agenda'),
      admDiaTotal: $('#adm-dia-total'),
      admProximos: $('#adm-proximos'),
      formBloqueio: $('#form-bloqueio'),
      bloqData: $('#bloq-data'),
      bloqInicio: $('#bloq-inicio'),
      bloqFim: $('#bloq-fim'),
      bloqMotivo: $('#bloq-motivo'),
      erroBloqueio: $('#erro-bloqueio'),
      admBloqueios: $('#adm-bloqueios'),
      formConfig: $('#form-config'),
      cfgWhats: $('#cfg-whats'),
      cfgInsta: $('#cfg-insta'),
      cfgEndereco: $('#cfg-endereco'),
      cfgAbertura: $('#cfg-abertura'),
      cfgFechamento: $('#cfg-fechamento'),
      cfgAlmocoIni: $('#cfg-almoco-ini'),
      cfgAlmocoFim: $('#cfg-almoco-fim'),
      cfgDias: $('#cfg-dias'),
      cfgPin: $('#cfg-pin'),
      cfgAviso: $('#cfg-aviso'),
      erroConfig: $('#erro-config'),
      cfgRestaurar: $('#cfg-restaurar')
    };
  }

  /* ---------- Utilidades ---------- */
  function today() { return S.todayISO(); }

  function dateLabelShort(iso) {
    var d = S.fromISO(iso);
    return S.DAY_SHORT[d.getDay()] + ', ' + S.pad2(d.getDate()) + '/' + S.pad2(d.getMonth() + 1);
  }

  function activeOn(iso) {
    return S.getAppointments().filter(function (a) { return a.date === iso && a.status !== 'cancelado'; });
  }

  function sortedByStart(list) {
    return list.slice().sort(function (a, b) {
      var ka = a.start || '', kb = b.start || '';
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }

  function clientWhatsLink(a) {
    var phone = S.canonPhone(a.clientPhone);
    var msg = 'Olá, ' + a.clientName.split(' ')[0] + '! Aqui é do Studio Bella Unhas, confirmando seu horário de ' +
      a.serviceName + ' em ' + S.formatDateShort(a.date) + ' às ' + a.start + '. Podemos confirmar?';
    return 'https://wa.me/55' + phone + '?text=' + encodeURIComponent(msg);
  }

  /* ---------- KPIs ---------- */
  function renderKpis() {
    var t = today();
    var end = S.addDays(t, 6);
    var all = S.getAppointments();
    var todayActive = all.filter(function (a) { return a.date === t && a.status !== 'cancelado'; });
    var weekActive = all.filter(function (a) { return a.date >= t && a.date <= end && a.status !== 'cancelado'; });
    var revenue = weekActive.reduce(function (sum, a) { return sum + Number(a.price || 0); }, 0);

    function kpi(label, value, suffix) {
      return '<div class="kpi"><span>' + label + '</span><strong>' + value +
        (suffix ? ' <small>' + suffix + '</small>' : '') + '</strong></div>';
    }
    var todayHtml = todayActive.length
      ? kpi('Hoje', todayActive.length, todayActive.length === 1 ? 'horário' : 'horários')
      : kpi('Hoje', 'Livre');
    var weekHtml = weekActive.length
      ? kpi('Próximos 7 dias', weekActive.length, weekActive.length === 1 ? 'agendamento' : 'agendamentos')
      : kpi('Próximos 7 dias', 'Livre');

    refs.kpis.innerHTML = todayHtml + weekHtml + kpi('Previsto (7 dias)', S.money(revenue));
  }

  /* ---------- Agenda do dia ---------- */
  function apptHtml(a, opts) {
    opts = opts || {};
    var actions = '';
    if (opts.actions) {
      if (a.status === 'agendado') {
        actions += '<button type="button" class="btn btn-success-soft" data-status="concluido" data-id="' + esc(a.id) + '">Concluir</button>';
        actions += '<button type="button" class="btn btn-danger-soft" data-status="cancelado" data-id="' + esc(a.id) + '">Cancelar</button>';
      } else {
        actions += '<button type="button" class="btn btn-ghost" data-status="agendado" data-id="' + esc(a.id) + '">Reabrir</button>';
      }
      if (a.status !== 'cancelado') {
        actions += '<a class="btn btn-whats" target="_blank" rel="noopener" href="' + esc(clientWhatsLink(a)) + '">WhatsApp</a>';
      }
    }
    return '<div class="appt' + (a.status === 'cancelado' ? ' is-cancelado' : '') + '" data-id="' + esc(a.id) + '">' +
      '<div class="appt-time"><strong>' + esc(a.start) + '</strong><span>até ' + esc(a.end) + '</span></div>' +
      '<div class="appt-body">' +
        '<strong>' + esc(a.clientName) + '</strong>' +
        '<span>' + esc(a.serviceName) + ' · ' + S.money(a.price) + ' · ' + esc(S.formatPhone(a.clientPhone)) + ' · ' + esc(a.protocol) + '</span>' +
        (a.notes ? '<span class="appt-notes">Obs.: ' + esc(a.notes) + '</span>' : '') +
      '</div>' +
      '<div class="appt-side">' +
        '<span class="badge badge-' + esc(a.status) + '">' + esc(STATUS_LABEL[a.status] || a.status) + '</span>' +
        (actions ? '<div class="appt-actions">' + actions + '</div>' : '') +
      '</div>' +
    '</div>';
  }

  function renderAgenda() {
    var iso = refs.admData.value;
    if (!iso || !S.isISO(iso)) { refs.admAgenda.innerHTML = ''; refs.admDiaTotal.textContent = ''; return; }
    var list = sortedByStart(S.getAppointments().filter(function (a) { return a.date === iso; }));
    var active = list.filter(function (a) { return a.status !== 'cancelado'; });
    var total = active.reduce(function (sum, a) { return sum + Number(a.price || 0); }, 0);
    refs.admDiaTotal.textContent = S.capitalize(S.formatDateLong(iso).split(',')[0]) + ', ' + S.formatDateShort(iso) + ' · ' +
      active.length + (active.length === 1 ? ' atendimento' : ' atendimentos') + ' · ' + S.money(total);

    if (!list.length) {
      var fechado = !S.isWorkday(iso, S.getConfig());
      refs.admAgenda.innerHTML = '<div class="empty-state"><strong>Nenhum agendamento neste dia</strong>' +
        (fechado ? 'Esse dia está fora dos dias de atendimento.' : 'Quando uma cliente agendar pelo site, o horário aparece aqui.') + '</div>';
      return;
    }
    refs.admAgenda.innerHTML = list.map(function (a) { return apptHtml(a, { actions: true }); }).join('');
  }

  function renderProximos() {
    var t = today();
    var end = S.addDays(t, 6);
    var list = S.getAppointments().filter(function (a) {
      return a.date >= t && a.date <= end && a.status === 'agendado';
    }).sort(function (a, b) {
      var ka = a.date + a.start, kb = b.date + b.start;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    if (!list.length) {
      refs.admProximos.innerHTML = '<div class="empty-state"><strong>Agenda livre nos próximos 7 dias</strong>Nenhum agendamento em aberto nesse período.</div>';
      return;
    }
    refs.admProximos.innerHTML = list.map(function (a) {
      return '<div class="appt">' +
        '<div class="appt-time"><strong>' + esc(a.start) + '</strong><span>' + esc(dateLabelShort(a.date)) + '</span></div>' +
        '<div class="appt-body"><strong>' + esc(a.clientName) + '</strong><span>' + esc(a.serviceName) + ' · ' + S.money(a.price) + '</span></div>' +
        '<div class="appt-side"><button type="button" class="btn btn-ghost btn-sm" data-ver-dia="' + esc(a.date) + '">Ver dia</button></div>' +
      '</div>';
    }).join('');
  }

  /* ---------- Bloqueios ---------- */
  function fillTimeSelects() {
    var cfg = S.getConfig();
    var startOptions = [], endOptions = [];
    for (var m = 6 * 60; m <= 23 * 60; m += 30) startOptions.push(S.fromMin(m));
    for (var e = 6 * 60 + 30; e <= 23 * 60 + 30; e += 30) endOptions.push(S.fromMin(e));

    var prevStart = refs.bloqInicio.value, prevEnd = refs.bloqFim.value;
    refs.bloqInicio.innerHTML = startOptions.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('');
    refs.bloqFim.innerHTML = endOptions.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('');

    var defStart = startOptions.indexOf(prevStart) !== -1 ? prevStart : (startOptions.indexOf(cfg.openTime) !== -1 ? cfg.openTime : '09:00');
    refs.bloqInicio.value = defStart;
    var defEnd = S.fromMin(S.toMin(defStart) + 60);
    var hasEnd = endOptions.indexOf(defEnd) !== -1;
    if (endOptions.indexOf(prevEnd) !== -1 && prevEnd > defStart) refs.bloqFim.value = prevEnd;
    else refs.bloqFim.value = hasEnd ? defEnd : '23:30';
  }

  function renderBlocks() {
    var t = today();
    var list = S.getBlocks().filter(function (b) { return b.date >= t; }).sort(function (a, b) {
      var ka = a.date + a.start, kb = b.date + b.start;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    if (!list.length) {
      refs.admBloqueios.innerHTML = '<div class="empty-state"><strong>Nenhum bloqueio futuro</strong>Use o formulário acima para bloquear horários pontuais.</div>';
      return;
    }
    refs.admBloqueios.innerHTML = list.map(function (b) {
      return '<div class="block-chip">' +
        '<span><strong>' + esc(dateLabelShort(b.date)) + ' · ' + esc(b.start) + '–' + esc(b.end) + '</strong> — ' + esc(b.reason) + '</span>' +
        '<button type="button" class="link-btn" data-remover-bloqueio="' + esc(b.id) + '">Remover</button>' +
      '</div>';
    }).join('');
  }

  /* ---------- Configurações ---------- */
  function fillConfigForm() {
    var cfg = S.getConfig();
    refs.cfgWhats.value = cfg.whatsapp;
    refs.cfgInsta.value = cfg.instagram;
    refs.cfgEndereco.value = cfg.address;
    refs.cfgAbertura.value = cfg.openTime;
    refs.cfgFechamento.value = cfg.closeTime;
    refs.cfgAlmocoIni.value = cfg.lunchStart;
    refs.cfgAlmocoFim.value = cfg.lunchEnd;
    refs.cfgPin.value = cfg.pin;
    refs.cfgAviso.value = cfg.minNoticeMin;
    $$('input[type="checkbox"]', refs.cfgDias).forEach(function (cb) {
      cb.checked = cfg.workdays.indexOf(Number(cb.value)) !== -1;
    });
  }

  function saveConfigFromForm() {
    var workdays = $$('input[type="checkbox"]', refs.cfgDias).filter(function (cb) { return cb.checked; }).map(function (cb) { return Number(cb.value); });
    try {
      S.saveConfig({
        whatsapp: refs.cfgWhats.value,
        instagram: refs.cfgInsta.value,
        address: refs.cfgEndereco.value,
        openTime: refs.cfgAbertura.value,
        closeTime: refs.cfgFechamento.value,
        lunchStart: refs.cfgAlmocoIni.value,
        lunchEnd: refs.cfgAlmocoFim.value,
        workdays: workdays,
        pin: refs.cfgPin.value,
        minNoticeMin: refs.cfgAviso.value
      });
      refs.erroConfig.textContent = '';
      App.toast('Configurações salvas com sucesso!', 'success');
      fillConfigForm();
      renderKpis();
      renderProximos();
      renderBlocks();
      App.refresh();
    } catch (err) {
      refs.erroConfig.textContent = err.message;
      App.toast(err.message, 'error');
    }
  }

  /* ---------- Render geral ---------- */
  function renderAll() {
    if (!refs.admData.value) refs.admData.value = today();
    if (!refs.bloqData.value) refs.bloqData.value = today();
    refs.bloqData.min = today();
    renderKpis();
    renderAgenda();
    renderProximos();
    fillTimeSelects();
    renderBlocks();
    fillConfigForm();
  }

  /* ---------- Login / views ---------- */
  function showLogin() {
    refs.login.hidden = false;
    refs.app.hidden = true;
    refs.erroPin.textContent = '';
    refs.pin.value = '';
  }

  function showApp() {
    refs.login.hidden = true;
    refs.app.hidden = false;
    renderAll();
  }

  function open() {
    if (authenticated) showApp(); else showLogin();
    App.openModal('modal-admin');
    if (authenticated) return;
    setTimeout(function () { refs.pin.focus(); }, 40);
  }

  /* ---------- Eventos ---------- */
  function bind() {
    refs.login.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var cfg = S.getConfig();
      var typed = S.digits(refs.pin.value);
      if (!typed) { refs.erroPin.textContent = 'Digite o PIN de acesso.'; return; }
      if (typed !== cfg.pin) {
        refs.erroPin.textContent = 'PIN incorreto. Tente novamente.';
        refs.pin.value = '';
        refs.pin.focus();
        return;
      }
      authenticated = true;
      refs.erroPin.textContent = '';
      showApp();
      App.toast('Bem-vinda de volta!', 'success');
    });

    refs.sair.addEventListener('click', function () {
      authenticated = false;
      App.closeModal(refs.modal);
      showLogin();
      App.toast('Você saiu da área da profissional.');
    });

    // Abas
    refs.tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var name = tab.getAttribute('data-tab');
        refs.tabs.forEach(function (t) {
          var on = t === tab;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        refs.panels.forEach(function (p) { p.hidden = p.getAttribute('data-tabpanel') !== name; });
        if (name === 'bloqueios') { fillTimeSelects(); renderBlocks(); }
        if (name === 'config') fillConfigForm();
        if (name === 'agenda') { renderKpis(); renderAgenda(); renderProximos(); }
      });
    });

    // Agenda do dia
    refs.admData.addEventListener('change', renderAgenda);
    refs.admHoje.addEventListener('click', function () {
      refs.admData.value = today();
      renderAgenda();
    });

    refs.admAgenda.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-status]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var status = btn.getAttribute('data-status');
      var appt = S.getAppointments().filter(function (a) { return a.id === id; })[0];
      if (!appt) return;
      if (status === 'cancelado') {
        var ok = window.confirm('Cancelar o agendamento de ' + appt.clientName + ' (' + appt.serviceName + ', ' + appt.start + ')?\n\nO horário será liberado na agenda do site.');
        if (!ok) return;
      }
      try {
        S.updateAppointmentStatus(id, status);
        var msg = status === 'concluido' ? 'Atendimento marcado como concluído.' : status === 'cancelado' ? 'Agendamento cancelado e horário liberado.' : 'Agendamento reaberto.';
        App.toast(msg, 'success');
        renderAll();
        App.refresh();
      } catch (err) { App.toast(err.message, 'error'); }
    });

    refs.admProximos.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-ver-dia]');
      if (!btn) return;
      var iso = btn.getAttribute('data-ver-dia');
      refs.admData.value = iso;
      renderAgenda();
      refs.admAgenda.scrollIntoView({ behavior: 'smooth', block: 'center' });
      refs.admData.focus();
    });

    // Bloqueios
    refs.bloqInicio.addEventListener('change', function () {
      var s = S.toMin(refs.bloqInicio.value), e = S.toMin(refs.bloqFim.value);
      if (!isNaN(s) && !isNaN(e) && e <= s) {
        refs.bloqFim.value = S.fromMin(Math.min(s + 60, 23 * 60 + 30));
      }
    });

    refs.formBloqueio.addEventListener('submit', function (ev) {
      ev.preventDefault();
      refs.erroBloqueio.textContent = '';
      try {
        var block = S.addBlock({
          date: refs.bloqData.value,
          start: refs.bloqInicio.value,
          end: refs.bloqFim.value,
          reason: refs.bloqMotivo.value
        });
        refs.bloqMotivo.value = '';
        App.toast('Horário bloqueado: ' + dateLabelShort(block.date) + ' das ' + block.start + ' às ' + block.end + '.', 'success');
        renderBlocks();
        renderProximos();
        renderKpis();
        if (refs.admData.value === block.date) renderAgenda();
        App.refresh();
      } catch (err) {
        refs.erroBloqueio.textContent = err.message;
        App.toast(err.message, 'error');
      }
    });

    refs.admBloqueios.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-remover-bloqueio]');
      if (!btn) return;
      var id = btn.getAttribute('data-remover-bloqueio');
      try {
        var block = S.getBlocks().filter(function (b) { return b.id === id; })[0];
        S.removeBlock(id);
        App.toast('Bloqueio removido. Os horários voltaram a ficar disponíveis.', 'success');
        renderBlocks();
        if (block && refs.admData.value === block.date) renderAgenda();
        renderProximos();
        renderKpis();
        App.refresh();
      } catch (err) { App.toast(err.message, 'error'); }
    });

    // Configurações
    refs.formConfig.addEventListener('submit', function (ev) {
      ev.preventDefault();
      saveConfigFromForm();
    });

    refs.cfgRestaurar.addEventListener('click', function () {
      var ok = window.confirm('Restaurar as configurações padrão?\n\nWhatsApp, PIN, horários e dias de atendimento voltam ao original. Agendamentos e bloqueios não são afetados.');
      if (!ok) return;
      S.resetConfig();
      refs.erroConfig.textContent = '';
      fillConfigForm();
      fillTimeSelects();
      renderAll();
      App.refresh();
      App.toast('Configurações restauradas para o padrão.', 'success');
    });
  }

  function init() {
    cache();
    bind();
  }

  window.Admin = {
    open: open,
    _isAuthenticated: function () { return authenticated; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

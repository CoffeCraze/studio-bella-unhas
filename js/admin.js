/* ============================================================
   Studio Bella Unhas — admin.js
   Área da profissional: login por PIN, agenda do dia,
   próximos 7 dias, bloqueios de horário e configurações.
   Todas as ações passam pela API /api/agenda (agenda compartilhada).
   ============================================================ */
(function () {
  'use strict';

  var S = window.Store;
  var App = window.App;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var esc = App.esc;

  var token = null;
  var authenticated = false;
  var adminState = null; // { config, services, appointments, blocks, ... }
  var loginBusy = false;
  var refs = {};

  var STATUS_LABEL = { agendado: 'Agendado', concluido: 'Concluído', cancelado: 'Cancelado' };

  function cache() {
    refs = {
      modal: $('#modal-admin'),
      login: $('#admin-login'),
      pin: $('#admin-pin'),
      erroPin: $('#erro-pin'),
      loginBtn: $('#admin-login button[type="submit"]'),
      app: $('#admin-app'),
      setup: $('#admin-setup'),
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

  /* ---------- Dados do painel ---------- */
  function cfg() { return adminState ? adminState.config : S.getConfig(); }
  function appts() { return adminState && Array.isArray(adminState.appointments) ? adminState.appointments : []; }
  function blocks() { return adminState && Array.isArray(adminState.blocks) ? adminState.blocks : []; }

  /* ---------- Utilidades ---------- */
  function today() { return S.todayISO(); }

  function dateLabelShort(iso) {
    var d = S.fromISO(iso);
    return S.DAY_SHORT[d.getDay()] + ', ' + S.pad2(d.getDate()) + '/' + S.pad2(d.getMonth() + 1);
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

  function applyAdminState(res) {
    if (res && res.admin) adminState = res.admin;
    else if (res && res.config && res.appointments) adminState = res;
  }

  function handleAuthError(err) {
    if (err && (err.code === 'UNAUTHORIZED' || err.status === 401)) {
      token = null;
      authenticated = false;
      adminState = null;
      showLogin();
      refs.erroPin.textContent = 'Sessão expirada. Entre novamente com o PIN.';
      return true;
    }
    return false;
  }

  /* ---------- KPIs ---------- */
  function renderKpis() {
    var t = today();
    var end = S.addDays(t, 6);
    var all = appts();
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
    var list = sortedByStart(appts().filter(function (a) { return a.date === iso; }));
    var active = list.filter(function (a) { return a.status !== 'cancelado'; });
    var total = active.reduce(function (sum, a) { return sum + Number(a.price || 0); }, 0);
    refs.admDiaTotal.textContent = S.capitalize(S.formatDateLong(iso).split(',')[0]) + ', ' + S.formatDateShort(iso) + ' · ' +
      active.length + (active.length === 1 ? ' atendimento' : ' atendimentos') + ' · ' + S.money(total);

    if (!list.length) {
      var fechado = !S.isWorkday(iso, cfg());
      refs.admAgenda.innerHTML = '<div class="empty-state"><strong>Nenhum agendamento neste dia</strong>' +
        (fechado ? 'Esse dia está fora dos dias de atendimento.' : 'Quando uma cliente agendar pelo site, o horário aparece aqui.') + '</div>';
      return;
    }
    refs.admAgenda.innerHTML = list.map(function (a) { return apptHtml(a, { actions: true }); }).join('');
  }

  function renderProximos() {
    var t = today();
    var end = S.addDays(t, 6);
    var list = appts().filter(function (a) {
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
    var c = cfg();
    var startOptions = [], endOptions = [];
    for (var m = 6 * 60; m <= 23 * 60; m += 30) startOptions.push(S.fromMin(m));
    for (var e = 6 * 60 + 30; e <= 23 * 60 + 30; e += 30) endOptions.push(S.fromMin(e));

    var prevStart = refs.bloqInicio.value, prevEnd = refs.bloqFim.value;
    refs.bloqInicio.innerHTML = startOptions.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('');
    refs.bloqFim.innerHTML = endOptions.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('');

    var defStart = startOptions.indexOf(prevStart) !== -1 ? prevStart : (startOptions.indexOf(c.openTime) !== -1 ? c.openTime : '09:00');
    refs.bloqInicio.value = defStart;
    var defEnd = S.fromMin(S.toMin(defStart) + 60);
    var hasEnd = endOptions.indexOf(defEnd) !== -1;
    if (endOptions.indexOf(prevEnd) !== -1 && prevEnd > defStart) refs.bloqFim.value = prevEnd;
    else refs.bloqFim.value = hasEnd ? defEnd : '23:30';
  }

  function renderBlocks() {
    var t = today();
    var list = blocks().filter(function (b) { return b.date >= t; }).sort(function (a, b) {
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
    var c = cfg();
    refs.cfgWhats.value = c.whatsapp;
    refs.cfgInsta.value = c.instagram;
    refs.cfgEndereco.value = c.address;
    refs.cfgAbertura.value = c.openTime;
    refs.cfgFechamento.value = c.closeTime;
    refs.cfgAlmocoIni.value = c.lunchStart;
    refs.cfgAlmocoFim.value = c.lunchEnd;
    refs.cfgPin.value = ''; // o PIN atual nunca é enviado ao navegador
    refs.cfgAviso.value = c.minNoticeMin;
    $$('input[type="checkbox"]', refs.cfgDias).forEach(function (cb) {
      cb.checked = c.workdays.indexOf(Number(cb.value)) !== -1;
    });
  }

  async function saveConfigFromForm() {
    var btn = refs.formConfig.querySelector('button[type="submit"]');
    var workdays = $$('input[type="checkbox"]', refs.cfgDias).filter(function (cb) { return cb.checked; }).map(function (cb) { return Number(cb.value); });
    var patch = {
      whatsapp: refs.cfgWhats.value,
      instagram: refs.cfgInsta.value,
      address: refs.cfgEndereco.value,
      openTime: refs.cfgAbertura.value,
      closeTime: refs.cfgFechamento.value,
      lunchStart: refs.cfgAlmocoIni.value,
      lunchEnd: refs.cfgAlmocoFim.value,
      workdays: workdays,
      minNoticeMin: refs.cfgAviso.value
    };
    var newPin = refs.cfgPin.value.trim();
    if (newPin) patch.pin = newPin;
    if (btn) btn.disabled = true;
    try {
      var res = await S.adminSaveConfig(token, patch);
      applyAdminState(res);
      refs.erroConfig.textContent = '';
      App.toast('Configurações salvas com sucesso!', 'success');
      renderAll();
      await App.refresh({ local: true });
    } catch (err) {
      if (!handleAuthError(err)) {
        refs.erroConfig.textContent = err.message;
        App.toast(err.message, 'error');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- Aviso de configuração inicial (antes de divulgar o site) ---------- */
  function renderSetup() {
    if (!refs.setup) return;
    var setup = adminState && adminState.setup;
    if (!setup) { refs.setup.hidden = true; refs.setup.innerHTML = ''; return; }
    var labels = { whatsapp: 'WhatsApp', instagram: 'Instagram', address: 'endereço' };
    var items = [];
    if (setup.pinIsDefault) items.push('PIN padrão <strong>1234</strong> ainda está ativo');
    (setup.placeholderFields || []).forEach(function (f) {
      if (labels[f]) items.push(labels[f] + ' de exemplo');
    });
    if (!items.length) { refs.setup.hidden = true; refs.setup.innerHTML = ''; return; }
    refs.setup.hidden = false;
    refs.setup.innerHTML = '<strong>Antes de divulgar o site:</strong> ' + items.join(' · ') +
      ' — <button type="button" class="link-btn" data-setup-config>revisar em Configurações</button>';
  }

  /* ---------- Render geral ---------- */
  function renderAll() {
    if (!adminState) return;
    if (!refs.admData.value) refs.admData.value = today();
    if (!refs.bloqData.value) refs.bloqData.value = today();
    refs.bloqData.min = today();
    renderSetup();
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

  function showLoading() {
    refs.login.hidden = true;
    refs.app.hidden = false;
    if (!adminState) {
      refs.kpis.innerHTML = '<div class="kpi"><span>Carregando agenda…</span></div>';
    }
  }

  async function loadAndShow() {
    showLoading();
    try {
      var res = await S.adminData(token);
      adminState = res;
      // Mantém o snapshot público do site alinhado com o que o painel acabou de ler
      S.applyAdminSnapshot(res);
      refs.admData.value = refs.admData.value || today();
      refs.bloqData.value = refs.bloqData.value || today();
      renderAll();
      if (App && typeof App.refresh === 'function') App.refresh({ local: true });
      return true;
    } catch (err) {
      if (!handleAuthError(err)) {
        App.toast(err.message, 'error');
        if (refs.kpis) refs.kpis.innerHTML = '<div class="kpi"><span>Não foi possível carregar a agenda</span></div>';
      }
      return false;
    }
  }

  function open() {
    App.openModal('modal-admin');
    if (authenticated && token) {
      loadAndShow();
      return;
    }
    showLogin();
    setTimeout(function () { refs.pin.focus(); }, 40);
  }

  /* ---------- Eventos ---------- */
  function bind() {
    refs.login.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var typed = S.digits(refs.pin.value);
      if (!typed) { refs.erroPin.textContent = 'Digite o PIN de acesso.'; return; }
      if (loginBusy) return;
      loginBusy = true;
      refs.loginBtn.disabled = true;
      refs.loginBtn.textContent = 'Entrando…';
      try {
        var res = await S.adminLogin(typed);
        token = res.token;
        authenticated = true;
        adminState = null;
        refs.erroPin.textContent = '';
        refs.pin.value = '';
        await loadAndShow();
        App.toast('Bem-vinda de volta!', 'success');
      } catch (err) {
        refs.erroPin.textContent = err.code === 'BAD_PIN' ? 'PIN incorreto. Tente novamente.' : err.message;
        refs.pin.value = '';
        refs.pin.focus();
      } finally {
        loginBusy = false;
        refs.loginBtn.disabled = false;
        refs.loginBtn.textContent = 'Entrar';
      }
    });

    refs.sair.addEventListener('click', function () {
      token = null;
      authenticated = false;
      adminState = null;
      App.closeModal(refs.modal);
      showLogin();
      App.toast('Você saiu da área da profissional.');
    });

    if (refs.setup) {
      refs.setup.addEventListener('click', function (ev) {
        if (!ev.target.closest('[data-setup-config]')) return;
        var tab = refs.tabs.filter(function (t) { return t.getAttribute('data-tab') === 'config'; })[0];
        if (tab) tab.click();
      });
    }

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

    refs.admAgenda.addEventListener('click', async function (ev) {
      var btn = ev.target.closest('button[data-status]');
      if (!btn || btn.disabled) return;
      var id = btn.getAttribute('data-id');
      var status = btn.getAttribute('data-status');
      var appt = appts().filter(function (a) { return a.id === id; })[0];
      if (!appt) return;
      if (status === 'cancelado') {
        var ok = window.confirm('Cancelar o agendamento de ' + appt.clientName + ' (' + appt.serviceName + ', ' + appt.start + ')?\n\nO horário será liberado na agenda do site.');
        if (!ok) return;
      }
      btn.disabled = true;
      try {
        var res = await S.adminSetStatus(token, id, status);
        applyAdminState(res);
        var msg = status === 'concluido' ? 'Atendimento marcado como concluído.' : status === 'cancelado' ? 'Agendamento cancelado e horário liberado.' : 'Agendamento reaberto.';
        App.toast(msg, 'success');
        renderAll();
        await App.refresh({ local: true });
      } catch (err) {
        if (!handleAuthError(err)) App.toast(err.message, 'error');
        if (btn.isConnected) btn.disabled = false;
      }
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

    refs.formBloqueio.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      refs.erroBloqueio.textContent = '';
      var btn = refs.formBloqueio.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        var res = await S.adminAddBlock(token, {
          date: refs.bloqData.value,
          start: refs.bloqInicio.value,
          end: refs.bloqFim.value,
          reason: refs.bloqMotivo.value
        });
        applyAdminState(res);
        var block = res.block;
        refs.bloqMotivo.value = '';
        App.toast('Horário bloqueado: ' + dateLabelShort(block.date) + ' das ' + block.start + ' às ' + block.end + '.', 'success');
        renderAll();
        await App.refresh({ local: true });
      } catch (err) {
        if (!handleAuthError(err)) {
          refs.erroBloqueio.textContent = err.message;
          App.toast(err.message, 'error');
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    refs.admBloqueios.addEventListener('click', async function (ev) {
      var btn = ev.target.closest('[data-remover-bloqueio]');
      if (!btn || btn.disabled) return;
      var id = btn.getAttribute('data-remover-bloqueio');
      btn.disabled = true;
      try {
        var res = await S.adminRemoveBlock(token, id);
        applyAdminState(res);
        App.toast('Bloqueio removido. Os horários voltaram a ficar disponíveis.', 'success');
        renderAll();
        await App.refresh({ local: true });
      } catch (err) {
        if (!handleAuthError(err)) App.toast(err.message, 'error');
        if (btn.isConnected) btn.disabled = false;
      }
    });

    // Configurações
    refs.formConfig.addEventListener('submit', function (ev) {
      ev.preventDefault();
      saveConfigFromForm();
    });

    refs.cfgRestaurar.addEventListener('click', async function () {
      var ok = window.confirm('Restaurar as configurações padrão?\n\nWhatsApp, PIN, horários e dias de atendimento voltam ao original. Agendamentos e bloqueios não são afetados.');
      if (!ok) return;
      if (refs.cfgRestaurar.disabled) return;
      refs.cfgRestaurar.disabled = true;
      try {
        var res = await S.adminResetConfig(token);
        applyAdminState(res);
        refs.erroConfig.textContent = '';
        renderAll();
        await App.refresh({ local: true });
        App.toast('Configurações restauradas para o padrão.', 'success');
      } catch (err) {
        if (!handleAuthError(err)) {
          refs.erroConfig.textContent = err.message;
          App.toast(err.message, 'error');
        }
      } finally {
        refs.cfgRestaurar.disabled = false;
      }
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

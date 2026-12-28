/* ============================================================
   Studio Bella Unhas — js/store.js
   Camada de dados do navegador: mantém uma cópia pública da
   agenda (configuração + intervalos ocupados) e conversa com
   a API /api/agenda para agendar, consultar, cancelar e para
   o painel da profissional.
   ============================================================ */
(function (global) {
  'use strict';

  var Core = global.AgendaCore;
  if (!Core) throw new Error('AgendaCore não foi carregado.');

  var API_URL = (global.BELLA_API_BASE || '') + '/api/agenda';
  var TIMEZONE_PADRAO = 'America/Sao_Paulo';

  var snapshot = {
    config: Core.normalizeConfig({}),
    busy: [],
    loaded: false,
    error: null
  };
  var clockOffset = 0;
  var timezone = TIMEZONE_PADRAO;

  /* ---------- Relógio do studio ---------- */
  function nowInfo() {
    return Core.nowInfo(new Date(Date.now() + clockOffset), timezone);
  }

  function applyPublic(data) {
    if (!data || typeof data !== 'object') return;
    snapshot.config = Core.normalizeConfig(data.config || {});
    snapshot.busy = Array.isArray(data.busy) ? data.busy : [];
    if (typeof data.timezone === 'string' && data.timezone) timezone = data.timezone;
    if (data.now) {
      var t = Date.parse(data.now);
      if (!isNaN(t)) clockOffset = t - Date.now();
    }
    snapshot.loaded = true;
    snapshot.error = null;
  }

  /* ---------- HTTP ---------- */
  function request(method, body, token) {
    if (typeof fetch !== 'function') {
      var fe = new Error('Seu navegador não suporta a agenda online.');
      fe.code = 'NO_FETCH';
      return Promise.reject(fe);
    }
    if (method !== 'GET' && typeof location !== 'undefined' && location.protocol === 'file:' && !global.BELLA_API_BASE) {
      var oe = new Error('A agenda online precisa do site publicado (ou de "npm run dev" no seu computador).');
      oe.code = 'OFFLINE';
      return Promise.reject(oe);
    }
    var opts = { method: method, cache: 'no-store', headers: {} };
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(API_URL, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!res.ok || !data || data.ok === false) {
          var err = new Error((data && data.error) || 'Não foi possível concluir a operação. Tente novamente.');
          err.code = (data && data.code) || ('HTTP_' + res.status);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }, function () {
      var ne = new Error('Não foi possível conectar à agenda. Verifique sua internet e tente novamente.');
      ne.code = 'NETWORK';
      throw ne;
    });
  }

  /* ---------- Estado público ---------- */
  function load(opts) {
    return request('GET').then(function (data) {
      applyPublic(data);
      return true;
    }).catch(function (err) {
      snapshot.error = err.message || 'Não foi possível carregar a agenda.';
      if (opts && opts.throwOnError) throw err;
      return false;
    });
  }

  function stateForCore() {
    return { config: snapshot.config, busy: snapshot.busy };
  }

  function getConfig() { return Core.normalizeConfig(snapshot.config); }
  function getServices() { return Core.getServices(); }
  function getService(id) { return Core.getService(id); }
  function isWorkday(dateISO) { return Core.isWorkday(snapshot.config, dateISO); }
  function getAvailableSlots(dateISO, serviceId) { return Core.getAvailableSlots(stateForCore(), dateISO, serviceId, nowInfo()); }
  function dayStatus(dateISO, serviceId) { return Core.dayStatus(stateForCore(), dateISO, serviceId, nowInfo()); }
  function nextAvailableSlot(serviceId, startISO, maxDays) { return Core.nextAvailableSlot(stateForCore(), serviceId, startISO || Core.todayISO(nowInfo()), maxDays || 45, nowInfo()); }
  /* ---------- Dados de configuração do site ---------- */
  function hasRealWhatsApp() {
    var w = snapshot.config.whatsapp;
    return !!w && w !== Core.DEFAULT_CONFIG.whatsapp;
  }
  function hasRealInstagram() {
    var i = snapshot.config.instagram;
    return !!i && i !== Core.DEFAULT_CONFIG.instagram;
  }
  function hasRealAddress() {
    var a = snapshot.config.address;
    return !!a && a !== Core.DEFAULT_CONFIG.address;
  }
  function buildWhatsAppLink(text) { return Core.buildWhatsAppLink(snapshot.config, text); }

  /* Aplica localmente um snapshot do painel (usado ao abrir/recarregar o painel) */
  function applyAdminSnapshot(res) {
    if (!res || !res.config || !Array.isArray(res.appointments)) return;
    var coreState = {
      appointments: res.appointments,
      blocks: Array.isArray(res.blocks) ? res.blocks : []
    };
    var now = nowInfo();
    applyPublic({
      config: res.config,
      busy: Core.publicBusy(coreState, now),
      now: res.now || now.iso,
      timezone: res.timezone || timezone
    });
  }

  /* ---------- Ações públicas ---------- */
  function book(payload) {
    return request('POST', { action: 'book', payload: payload }).then(function (res) {
      if (res.public) applyPublic(res.public);
      return res.appointment;
    });
  }

  function find(query) {
    return request('POST', { action: 'find', query: query }).then(function (res) {
      return Array.isArray(res.appointments) ? res.appointments : [];
    });
  }

  function cancel(id, protocol) {
    return request('POST', { action: 'cancel', id: id, protocol: protocol }).then(function (res) {
      if (res.public) applyPublic(res.public);
      return res.appointment;
    });
  }

  /* ---------- Painel da profissional ---------- */
  function adminLogin(pin) {
    return request('POST', { action: 'adminLogin', pin: pin });
  }

  function adminData(token) {
    return request('POST', { action: 'adminData' }, token);
  }

  function afterAdmin(res) {
    if (res && res.public) applyPublic(res.public);
    return res;
  }

  function adminSetStatus(token, id, status) {
    return request('POST', { action: 'adminSetStatus', id: id, status: status }, token).then(afterAdmin);
  }
  function adminAddBlock(token, payload) {
    return request('POST', { action: 'adminAddBlock', payload: payload }, token).then(afterAdmin);
  }
  function adminRemoveBlock(token, id) {
    return request('POST', { action: 'adminRemoveBlock', id: id }, token).then(afterAdmin);
  }
  function adminSaveConfig(token, patch) {
    return request('POST', { action: 'adminSaveConfig', patch: patch }, token).then(afterAdmin);
  }
  function adminResetConfig(token) {
    return request('POST', { action: 'adminResetConfig' }, token).then(afterAdmin);
  }

  global.Store = {
    /* Constantes e utilitários */
    DEFAULT_CONFIG: Core.DEFAULT_CONFIG,
    SERVICES: Core.SERVICES,
    DAY_NAMES: Core.DAY_NAMES,
    DAY_SHORT: Core.DAY_SHORT,
    MONTH_NAMES: Core.MONTH_NAMES,
    clone: Core.clone,
    toMin: Core.toMin,
    fromMin: Core.fromMin,
    toISO: Core.toISO,
    fromISO: Core.fromISO,
    isISO: Core.isISO,
    todayISO: function () { return Core.todayISO(nowInfo()); },
    addDays: Core.addDays,
    formatDateLong: Core.formatDateLong,
    formatDateShort: Core.formatDateShort,
    formatDuration: Core.formatDuration,
    money: Core.money,
    digits: Core.digits,
    canonPhone: Core.canonPhone,
    formatPhone: Core.formatPhone,
    pad2: Core.pad2,
    capitalize: Core.capitalize,
    nowInfo: nowInfo,

    /* Estado público e consultas síncronas */
    load: load,
    getConfig: getConfig,
    getServices: getServices,
    getService: getService,
    isWorkday: isWorkday,
    getAvailableSlots: getAvailableSlots,
    dayStatus: dayStatus,
    nextAvailableSlot: nextAvailableSlot,
    buildWhatsAppLink: buildWhatsAppLink,
    hasRealWhatsApp: hasRealWhatsApp,
    hasRealInstagram: hasRealInstagram,
    hasRealAddress: hasRealAddress,
    isLoaded: function () { return snapshot.loaded; },
    errorMessage: function () { return snapshot.error; },
    hasError: function () { return !!snapshot.error; },
    timezone: function () { return timezone; },

    /* Ações (assíncronas) */
    applyAdminSnapshot: applyAdminSnapshot,
    book: book,
    find: find,
    cancel: cancel,
    adminLogin: adminLogin,
    adminData: adminData,
    adminSetStatus: adminSetStatus,
    adminAddBlock: adminAddBlock,
    adminRemoveBlock: adminRemoveBlock,
    adminSaveConfig: adminSaveConfig,
    adminResetConfig: adminResetConfig
  };
})(window);

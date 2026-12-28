/* ============================================================
   Studio Bella Unhas — lib/agenda-service.js
   Serviço de agenda compartilhada: regras de negócio + controle
   de concorrência (compare-and-swap) + autenticação do painel.
   ============================================================ */
'use strict';

const crypto = require('crypto');
const Core = require('../../shared/agenda-core.js');

class AppError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = 'AppError';
    this.status = status || 400;
    this.code = code || 'BAD_REQUEST';
  }
}

function conflictError() {
  const e = new Error('conflict');
  e.code = 'CONFLICT';
  return e;
}

function isConflict(e) {
  return !!e && (e.code === 'CONFLICT' || e.name === 'ConflictError');
}

function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

function toAppError(e) {
  if (e instanceof AppError) return e;
  if (e && (e.code === 'VALIDATION' || e.code === 'SLOT_TAKEN')) {
    return new AppError(e.message, e.code === 'SLOT_TAKEN' ? 409 : 400, e.code);
  }
  return e;
}

function hashPin(pin, saltHex) {
  return crypto.scryptSync(String(pin), Buffer.from(saltHex, 'hex'), 32).toString('hex');
}

function verifyPin(pin, cfg) {
  try {
    const got = Buffer.from(hashPin(pin, cfg.pinSalt), 'hex');
    const expected = Buffer.from(cfg.pinHash, 'hex');
    return got.length === expected.length && crypto.timingSafeEqual(got, expected);
  } catch (e) {
    return false;
  }
}

function signToken(secret, ms, ttlMs) {
  const exp = ms + ttlMs;
  const payload = Buffer.from(JSON.stringify({ r: 'admin', exp: exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return { token: payload + '.' + sig, expiresAt: new Date(exp).toISOString() };
}

function verifyToken(secret, token, ms) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const expected = crypto.createHmac('sha256', secret).update(parts[0]).digest('base64url');
  const a = Buffer.from(parts[1]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return !!payload && payload.r === 'admin' && typeof payload.exp === 'number' && payload.exp > ms;
  } catch (e) {
    return false;
  }
}

function defaultConfigWithPin(pin) {
  const pinSalt = crypto.randomBytes(16).toString('hex');
  const cfg = Object.assign({}, Core.DEFAULT_CONFIG, {
    pinSalt: pinSalt,
    pinHash: hashPin(pin, pinSalt)
  });
  return cfg;
}

function createInitialState(nowInfo) {
  return {
    version: 2,
    secret: crypto.randomBytes(32).toString('hex'),
    config: defaultConfigWithPin(Core.DEFAULT_PIN),
    appointments: [],
    blocks: [],
    createdAt: (nowInfo && nowInfo.iso) || new Date().toISOString()
  };
}

/**
 * @param storage {{ read: () => Promise<{data: object, etag: string}|null>, write: (data: object, etag: string|null) => Promise<any> }}
 * @param options {{ timezone?: string, tokenTtlMs?: number, now?: () => object, loginLimit?: number }}
 */
function createAgendaService(storage, options) {
  options = options || {};
  const timezone = options.timezone || process.env.STUDIO_TZ || 'America/Sao_Paulo';
  const tokenTtlMs = options.tokenTtlMs || 12 * 60 * 60 * 1000;
  const loginLimit = options.loginLimit || 8;
  const getNowInfo = options.now || function () { return Core.nowInfo(new Date(), timezone); };
  const attempts = new Map();

  function currentNow() {
    const now = getNowInfo();
    if (typeof now.ms !== 'number') now.ms = Date.parse(now.iso) || Date.now();
    return now;
  }

  /* ---------- Snapshots ---------- */
  function publicSnapshot(state, now) {
    return {
      config: Core.publicConfig(state.config),
      services: Core.getServices(),
      busy: Core.publicBusy(state, now),
      now: now.iso || new Date(now.ms).toISOString(),
      timezone: timezone
    };
  }

  function setupStatus(state) {
    const cfg = Core.publicConfig(state.config);
    const placeholderFields = ['whatsapp', 'instagram', 'address'].filter(function (k) {
      return String(cfg[k] || '') === String(Core.DEFAULT_CONFIG[k] || '');
    });
    return {
      pinIsDefault: verifyPin(Core.DEFAULT_PIN, state.config),
      placeholderFields: placeholderFields
    };
  }

  function adminSnapshot(state, now) {
    return {
      config: Core.publicConfig(state.config),
      services: Core.getServices(),
      appointments: Core.clone(state.appointments || []),
      blocks: Core.clone(state.blocks || []),
      setup: setupStatus(state),
      now: now.iso || new Date(now.ms).toISOString(),
      timezone: timezone
    };
  }

  /* ---------- Leitura / escrita com CAS ---------- */
  async function readState() {
    for (let attempt = 0; attempt < 6; attempt++) {
      const current = await storage.read();
      if (current) return current;
      try {
        await storage.write(createInitialState(currentNow()), null);
      } catch (e) {
        if (!isConflict(e)) throw e;
      }
    }
    throw new AppError('Não foi possível acessar a agenda agora. Tente novamente.', 503, 'BUSY');
  }

  async function mutate(mutator) {
    for (let attempt = 0; attempt < 10; attempt++) {
      let current = null;
      try {
        current = await storage.read();
      } catch (e) {
        throw toAppError(e);
      }
      const state = current ? Core.clone(current.data) : createInitialState(currentNow());
      const etag = current ? current.etag : null;
      let out;
      try {
        out = mutator(state);
      } catch (e) {
        throw toAppError(e);
      }
      if (out && out.changed === false) return out.value;
      try {
        await storage.write(state, etag);
        return out ? out.value : undefined;
      } catch (e) {
        if (isConflict(e)) {
          await sleep(15 + Math.floor(Math.random() * 60));
          continue;
        }
        throw toAppError(e);
      }
    }
    throw new AppError('A agenda está movimentada agora. Tente novamente em instantes.', 503, 'BUSY');
  }

  function assertAdmin(state, token, now) {
    if (!verifyToken(state.secret, token, now.ms)) {
      throw new AppError('Sessão expirada ou inválida. Entre novamente com o PIN.', 401, 'UNAUTHORIZED');
    }
  }

  /* ---------- Público ---------- */
  async function getPublicState() {
    const current = await readState();
    return publicSnapshot(current.data, currentNow());
  }

  async function book(payload) {
    if (!payload || typeof payload !== 'object') throw new AppError('Dados do agendamento inválidos.', 400, 'VALIDATION');
    return mutate(function (state) {
      const now = currentNow();
      const appointment = Core.createAppointment(state, payload, now);
      state.appointments = state.appointments || [];
      state.appointments.push(appointment);
      return { value: { appointment: appointment, public: publicSnapshot(state, now) } };
    });
  }

  async function find(query) {
    const current = await readState();
    const now = currentNow();
    return { appointments: Core.findAppointments(current.data, String(query || '').slice(0, 120), now) };
  }

  async function cancel(id, protocol) {
    return mutate(function (state) {
      const now = currentNow();
      const appointment = Core.cancelByClient(state, String(id || ''), String(protocol || ''), now);
      return { value: { appointment: appointment, public: publicSnapshot(state, now) } };
    });
  }

  /* ---------- Painel da profissional ---------- */
  function rateKey(ip) { return String(ip || 'local'); }

  function checkLoginRate(key, ms) {
    const rec = attempts.get(key);
    if (!rec) return;
    if (rec.blockedUntil && rec.blockedUntil > ms) {
      throw new AppError('Muitas tentativas incorretas. Aguarde alguns minutos e tente novamente.', 429, 'RATE_LIMIT');
    }
  }

  function recordLoginFail(key, ms) {
    let rec = attempts.get(key);
    if (!rec || (rec.blockedUntil && rec.blockedUntil <= ms)) rec = { count: 0, blockedUntil: 0 };
    rec.count += 1;
    if (rec.count >= loginLimit) {
      rec.count = 0;
      rec.blockedUntil = ms + 10 * 60 * 1000;
    }
    attempts.set(key, rec);
  }

  async function adminLogin(pinRaw, ip) {
    const now = currentNow();
    const key = rateKey(ip);
    checkLoginRate(key, now.ms);
    const pin = Core.digits(pinRaw);
    const current = await readState();
    if (!/^\d{4,8}$/.test(pin) || !verifyPin(pin, current.data.config)) {
      recordLoginFail(key, now.ms);
      throw new AppError('PIN incorreto. Tente novamente.', 401, 'BAD_PIN');
    }
    attempts.delete(key);
    return signToken(current.data.secret, now.ms, tokenTtlMs);
  }

  async function adminData(token) {
    const current = await readState();
    const now = currentNow();
    assertAdmin(current.data, token, now);
    return adminSnapshot(current.data, now);
  }

  async function adminSetStatus(token, id, status) {
    return mutate(function (state) {
      const now = currentNow();
      assertAdmin(state, token, now);
      const appointment = Core.setAppointmentStatus(state, String(id || ''), String(status || ''), now);
      return { value: { appointment: appointment, admin: adminSnapshot(state, now), public: publicSnapshot(state, now) } };
    });
  }

  async function adminAddBlock(token, payload) {
    return mutate(function (state) {
      const now = currentNow();
      assertAdmin(state, token, now);
      const block = Core.createBlock(state, payload || {}, now);
      state.blocks = state.blocks || [];
      state.blocks.push(block);
      return { value: { block: block, admin: adminSnapshot(state, now), public: publicSnapshot(state, now) } };
    });
  }

  async function adminRemoveBlock(token, id) {
    return mutate(function (state) {
      const now = currentNow();
      assertAdmin(state, token, now);
      Core.removeBlock(state, String(id || ''));
      return { value: { removed: String(id || ''), admin: adminSnapshot(state, now), public: publicSnapshot(state, now) } };
    });
  }

  async function adminSaveConfig(token, patchRaw) {
    if (!patchRaw || typeof patchRaw !== 'object') throw new AppError('Configuração inválida.', 400, 'VALIDATION');
    return mutate(function (state) {
      const now = currentNow();
      assertAdmin(state, token, now);
      const patch = {};
      Object.keys(Core.DEFAULT_CONFIG).forEach(function (k) {
        if (patchRaw[k] !== undefined) patch[k] = patchRaw[k];
      });
      const base = Core.publicConfig(state.config);
      const nextPublic = Core.mergeConfig(base, patch);
      let pinHash = state.config.pinHash;
      let pinSalt = state.config.pinSalt;
      if (patchRaw.pin !== undefined && patchRaw.pin !== null && String(patchRaw.pin).trim() !== '') {
        const newPin = Core.validatePin(patchRaw.pin);
        pinSalt = crypto.randomBytes(16).toString('hex');
        pinHash = hashPin(newPin, pinSalt);
      }
      state.config = Object.assign({}, nextPublic, { pinHash: pinHash, pinSalt: pinSalt });
      return { value: { admin: adminSnapshot(state, now), public: publicSnapshot(state, now) } };
    });
  }

  async function adminResetConfig(token) {
    return mutate(function (state) {
      const now = currentNow();
      assertAdmin(state, token, now);
      state.config = defaultConfigWithPin(Core.DEFAULT_PIN);
      return { value: { admin: adminSnapshot(state, now), public: publicSnapshot(state, now) } };
    });
  }

  return {
    timezone: timezone,
    getPublicState: getPublicState,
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
}

module.exports = { createAgendaService: createAgendaService, AppError: AppError, conflictError: conflictError, isConflict: isConflict };

/* ============================================================
   Studio Bella Unhas — api/agenda.js
   Função serverless da Vercel: única porta de entrada da agenda
   compartilhada. GET devolve o estado público; POST executa
   ações (agendar, consultar, cancelar e painel da profissional).
   ============================================================ */
'use strict';

const { createAgendaService, AppError } = require('./_lib/agenda-service.js');

let service = null;
function getService() {
  if (!service) {
    const storage = process.env.AGENDA_STORAGE === 'memory'
      ? require('./_lib/storage-memory.js').createMemoryStorage()
      : require('./_lib/storage-blob.js');
    service = createAgendaService(storage);
  }
  return service;
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(data));
}

function getToken(req) {
  const h = req.headers && (req.headers.authorization || req.headers.Authorization);
  if (!h || typeof h !== 'string') return '';
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1] : '';
}

function clientIp(req) {
  const h = req.headers || {};
  const fwd = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  return String(Array.isArray(fwd) ? fwd[0] : fwd).split(',')[0].trim() ||
    (req.socket && req.socket.remoteAddress) || 'local';
}

function parseBody(req) {
  let body = req.body;
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') {
    if (body.length > 32 * 1024) throw new AppError('Requisição muito grande.', 413, 'TOO_LARGE');
    try {
      body = body ? JSON.parse(body) : {};
    } catch (e) {
      throw new AppError('JSON inválido.', 400, 'BAD_JSON');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Requisição inválida.', 400, 'BAD_REQUEST');
  }
  return body;
}

async function handle(req, res) {
  const svc = getService();

  if (req.method === 'GET') {
    const data = await svc.getPublicState();
    return send(res, 200, Object.assign({ ok: true }, data));
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return send(res, 405, { ok: false, error: 'Método não permitido.', code: 'METHOD_NOT_ALLOWED' });
  }

  const body = parseBody(req);
  const action = String(body.action || '');
  const token = getToken(req);
  let result;

  switch (action) {
    case 'book':
      result = await svc.book(body.payload);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'find':
      result = await svc.find(body.query);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'cancel':
      result = await svc.cancel(body.id, body.protocol);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminLogin':
      result = await svc.adminLogin(body.pin, clientIp(req));
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminData':
      result = await svc.adminData(token);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminSetStatus':
      result = await svc.adminSetStatus(token, body.id, body.status);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminAddBlock':
      result = await svc.adminAddBlock(token, body.payload);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminRemoveBlock':
      result = await svc.adminRemoveBlock(token, body.id);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminSaveConfig':
      result = await svc.adminSaveConfig(token, body.patch);
      return send(res, 200, Object.assign({ ok: true }, result));
    case 'adminResetConfig':
      result = await svc.adminResetConfig(token);
      return send(res, 200, Object.assign({ ok: true }, result));
    default:
      throw new AppError('Ação desconhecida.', 400, 'UNKNOWN_ACTION');
  }
}

module.exports = async function handler(req, res) {
  try {
    await handle(req, res);
  } catch (e) {
    if (e instanceof AppError) {
      return send(res, e.status, { ok: false, error: e.message, code: e.code });
    }
    if (e && (e.code === 'VALIDATION' || e.code === 'SLOT_TAKEN')) {
      return send(res, e.code === 'SLOT_TAKEN' ? 409 : 400, { ok: false, error: e.message, code: e.code });
    }
    console.error('[api/agenda] erro inesperado:', e);
    return send(res, 500, {
      ok: false,
      error: 'Não foi possível concluir a operação agora. Tente novamente em instantes.',
      code: 'INTERNAL'
    });
  }
};

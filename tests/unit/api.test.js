'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../../shared/agenda-core.js');

// Usa armazenamento em memória (não toca no Vercel Blob de produção)
process.env.AGENDA_STORAGE = 'memory';
const handler = require('../../api/agenda.js');

function invoke(method, body, headers) {
  return new Promise((resolve) => {
    const req = {
      method: method,
      headers: headers || {},
      body: body,
      socket: { remoteAddress: '127.0.0.1' }
    };
    const res = {
      statusCode: 0,
      headers: {},
      setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; },
      end(text) {
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        resolve({ status: this.statusCode, headers: this.headers, body: json });
      }
    };
    Promise.resolve(handler(req, res)).catch((e) => {
      resolve({ status: 599, headers: {}, body: { ok: false, error: String(e) } });
    });
  });
}

test('API: GET público com cabeçalhos de segurança e sem dados sensíveis', async () => {
  const res = await invoke('GET');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.headers['cache-control'], 'no-store, max-age=0');
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.body.config.whatsapp, '5511999999999');
  assert.equal(res.body.services.length, 7);
  assert.ok(Array.isArray(res.body.busy));
  assert.equal(res.body.config.pin, undefined);
  assert.equal(res.body.config.pinHash, undefined);
  assert.equal(res.body.config.secret, undefined);
});

test('API: métodos, JSON inválido, corpo grande e ação desconhecida', async () => {
  const put = await invoke('PUT', {});
  assert.equal(put.status, 405);
  assert.equal(put.headers.allow, 'GET, POST');
  assert.equal(put.body.code, 'METHOD_NOT_ALLOWED');

  const badJson = await invoke('POST', '{invalido');
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.code, 'BAD_JSON');

  const tooLarge = await invoke('POST', 'x'.repeat(33 * 1024));
  assert.equal(tooLarge.status, 413);
  assert.equal(tooLarge.body.code, 'TOO_LARGE');

  const array = await invoke('POST', []);
  assert.equal(array.status, 400);
  assert.equal(array.body.code, 'BAD_REQUEST');

  const unknown = await invoke('POST', { action: 'hackear' });
  assert.equal(unknown.status, 400);
  assert.equal(unknown.body.code, 'UNKNOWN_ACTION');
});

test('API: fluxo HTTP completo (agendar, consultar, login, painel, cancelar)', async () => {
  const pub = (await invoke('GET')).body;
  const now = Core.nowInfo(new Date(pub.now), pub.timezone);
  const next = Core.nextAvailableSlot({ config: pub.config, busy: pub.busy }, 'manicure-classica', Core.todayISO(now), 20, now);
  assert.ok(next, 'deveria existir um horário livre nos próximos dias');

  const payload = {
    serviceId: 'manicure-classica', date: next.date, start: next.time,
    clientName: 'Cliente API', clientPhone: '(21) 91234-5678', notes: 'via HTTP'
  };
  const booked = await invoke('POST', { action: 'book', payload: payload });
  assert.equal(booked.status, 200);
  assert.equal(booked.body.ok, true);
  const appt = booked.body.appointment;
  assert.match(appt.protocol, /^BL-[A-Z2-9]{6}$/);
  assert.ok(booked.body.public.busy.some((b) => b.date === next.date && b.start === next.time));

  const dup = await invoke('POST', { action: 'book', payload: Object.assign({}, payload, { clientName: 'Outra Pessoa' }) });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'SLOT_TAKEN');

  const found = await invoke('POST', { action: 'find', query: '21912345678' });
  assert.equal(found.status, 200);
  assert.equal(found.body.appointments.length, 1);
  assert.equal(found.body.appointments[0].id, appt.id);

  const noAuth = await invoke('POST', { action: 'adminData' });
  assert.equal(noAuth.status, 401);
  assert.equal(noAuth.body.code, 'UNAUTHORIZED');
  const badToken = await invoke('POST', { action: 'adminData' }, { authorization: 'Bearer abc.def' });
  assert.equal(badToken.status, 401);

  const login = await invoke('POST', { action: 'adminLogin', pin: '1234' }, { 'x-forwarded-for': '203.0.113.5' });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  const auth = { authorization: 'Bearer ' + login.body.token };
  const data = await invoke('POST', { action: 'adminData' }, auth);
  assert.equal(data.status, 200);
  assert.equal(data.body.appointments.length, 1);
  assert.equal(data.body.config.pinHash, undefined);
  assert.equal(data.body.setup.pinIsDefault, true);
  assert.ok(data.body.setup.placeholderFields.length === 3);

  const canceled = await invoke('POST', { action: 'cancel', id: appt.id, protocol: appt.protocol });
  assert.equal(canceled.status, 200);
  assert.equal(canceled.body.appointment.status, 'cancelado');
  const again = await invoke('POST', { action: 'cancel', id: appt.id, protocol: appt.protocol });
  assert.equal(again.status, 400);
  assert.equal(again.body.code, 'VALIDATION');
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAgendaService, AppError } = require('../../api/_lib/agenda-service.js');
const { createMemoryStorage } = require('../../api/_lib/storage-memory.js');

const TODAY = '2026-03-02'; // segunda-feira
const TOMORROW = '2026-03-03'; // terça-feira
const START_MS = Date.parse('2026-03-02T13:00:00.000Z'); // 10:00 em São Paulo

function makeClock(startMs) {
  let ms = startMs === undefined ? START_MS : startMs;
  return {
    getNow() {
      const iso = new Date(ms).toISOString();
      return { dateISO: TODAY, minutes: 600, iso: iso, ms: ms };
    },
    advance(delta) { ms += delta; }
  };
}

function makeService(opts) {
  opts = opts || {};
  const storage = opts.storage || createMemoryStorage();
  const clock = opts.clock || makeClock();
  const svc = createAgendaService(storage, {
    now: () => clock.getNow(),
    timezone: 'America/Sao_Paulo',
    tokenTtlMs: opts.tokenTtlMs,
    loginLimit: opts.loginLimit
  });
  return { svc, storage, clock };
}

function payload(overrides) {
  return Object.assign({
    serviceId: 'manicure-classica',
    date: TOMORROW,
    start: '09:00',
    clientName: 'Maria da Silva',
    clientPhone: '(11) 98888-7777',
    clientEmail: 'maria@example.com',
    notes: ''
  }, overrides || {});
}

async function rejects(promise, code) {
  await assert.rejects(promise, (e) => {
    assert.ok(e instanceof AppError, 'erro deveria ser AppError: ' + e);
    assert.equal(e.code, code);
    return true;
  });
}

test('estado inicial: criado uma vez, PIN com hash e snapshot público sem segredos', async () => {
  const { svc, storage } = makeService();
  const pub = await svc.getPublicState();
  assert.equal(pub.config.whatsApp, undefined);
  assert.equal(pub.config.pinHash, undefined);
  assert.equal(pub.config.secret, undefined);
  assert.equal(pub.services.length, 7);
  assert.deepEqual(pub.busy, []);
  assert.equal(pub.timezone, 'America/Sao_Paulo');
  assert.ok(pub.now);

  const raw = await storage.read();
  assert.equal(raw.data.config.pinHash.length, 64);
  assert.notEqual(raw.data.config.pinHash, '1234');
  assert.equal('pin' in raw.data.config, false, 'PIN não pode ser guardado em texto puro');
  assert.equal('pin' in pub.config, false);
  assert.ok(raw.data.secret.length >= 32);

  // segunda leitura não recria nem muda o estado
  const again = await storage.read();
  assert.equal(again.etag, raw.etag);
});

test('agendar: sucesso, snapshot atualizado e snapshot público sem dados pessoais', async () => {
  const { svc } = makeService();
  const res = await svc.book(payload());
  assert.match(res.appointment.protocol, /^BL-[A-Z2-9]{6}$/);
  assert.equal(res.appointment.end, '09:45');
  assert.equal(res.public.busy.length, 1);
  assert.deepEqual(res.public.busy[0], { date: TOMORROW, start: '09:00', end: '09:45' });

  const pubText = JSON.stringify(await svc.getPublicState());
  assert.ok(!pubText.includes('Maria'));
  assert.ok(!pubText.includes('98888'));
  assert.ok(!pubText.includes('maria@example.com'));
});

test('concorrência: duas reservas simultâneas no mesmo horário só uma vence', async () => {
  const { svc, storage } = makeService();
  const results = await Promise.allSettled([
    svc.book(payload({ clientName: 'Cliente Um', clientPhone: '11911112222' })),
    svc.book(payload({ clientName: 'Cliente Dois', clientPhone: '11933334444' }))
  ]);
  const ok = results.filter((r) => r.status === 'fulfilled');
  const fail = results.filter((r) => r.status === 'rejected');
  assert.equal(ok.length, 1);
  assert.equal(fail.length, 1);
  assert.equal(fail[0].reason.code, 'SLOT_TAKEN');
  assert.equal(fail[0].reason.status, 409);

  const raw = await storage.read();
  assert.equal(raw.data.appointments.length, 1);
});

test('concorrência: serviço longo bloqueia sobreposição de outro serviço', async () => {
  const { svc } = makeService();
  await svc.book(payload({ serviceId: 'combo-maos-pes', start: '09:00' })); // 09:00–10:45
  await rejects(svc.book(payload({ serviceId: 'manicure-classica', start: '10:30' })), 'SLOT_TAKEN');
  // 11:00 é permitido
  const res = await svc.book(payload({ serviceId: 'manicure-classica', start: '11:00' }));
  assert.equal(res.appointment.end, '11:45');
});

test('concorrência: retry após conflito de escrita relê o estado atualizado', async () => {
  const base = createMemoryStorage();
  let inject = true;
  const storage = {
    read: () => base.read(),
    async write(data, etag) {
      if (inject && etag !== null) {
        inject = false;
        const cur = await base.read();
        const data2 = JSON.parse(JSON.stringify(cur.data));
        data2.blocks.push({ id: 'bl_externo', date: TOMORROW, start: '09:00', end: '10:00', reason: 'Externo', createdAt: new Date(START_MS).toISOString() });
        await base.write(data2, cur.etag); // outra requisição gravou antes
      }
      return base.write(data, etag);
    }
  };
  const { svc } = makeService({ storage });
  await svc.getPublicState(); // inicializa o blob
  await rejects(svc.book(payload({ start: '09:00' })), 'SLOT_TAKEN');
  assert.equal(inject, false, 'o retry deveria ter acontecido');
  const raw = await base.read();
  assert.equal(raw.data.appointments.length, 0);
  assert.equal(raw.data.blocks.length, 1);
  // 10:00 está livre
  const res = await svc.book(payload({ start: '10:00' }));
  assert.equal(res.appointment.start, '10:00');
});

test('cliente: buscar e cancelar com código; horário volta a ficar livre', async () => {
  const { svc } = makeService();
  const booked = (await svc.book(payload())).appointment;

  const foundPhone = await svc.find('(11) 98888-7777');
  assert.equal(foundPhone.appointments.length, 1);
  const foundCode = await svc.find(booked.protocol.toLowerCase());
  assert.equal(foundCode.appointments[0].id, booked.id);
  assert.deepEqual((await svc.find('nada')).appointments, []);

  await rejects(svc.cancel(booked.id, 'BL-XXXXXX'), 'VALIDATION');
  const canceled = await svc.cancel(booked.id, booked.protocol);
  assert.equal(canceled.appointment.status, 'cancelado');
  assert.deepEqual(canceled.public.busy, []);

  // não pode cancelar duas vezes
  await rejects(svc.cancel(booked.id, booked.protocol), 'VALIDATION');
  // horário liberado
  const again = await svc.book(payload({ clientName: 'Outra Cliente' }));
  assert.equal(again.appointment.start, '09:00');
});

test('admin: PIN correto gera token; token inválido/expirado é rejeitado', async () => {
  const clock = makeClock();
  const { svc } = makeService({ clock, tokenTtlMs: 60 * 1000 });
  await svc.book(payload());

  await rejects(svc.adminLogin('0000', '1.2.3.4'), 'BAD_PIN');
  await rejects(svc.adminData('token-falso'), 'UNAUTHORIZED');
  await rejects(svc.adminData(''), 'UNAUTHORIZED');

  const login = await svc.adminLogin('1234', '1.2.3.4');
  assert.ok(login.token);
  assert.ok(login.expiresAt);
  const data = await svc.adminData(login.token);
  assert.equal(data.appointments.length, 1);
  assert.equal(data.appointments[0].clientName, 'Maria da Silva');
  assert.equal(data.config.pinHash, undefined);
  assert.equal(data.config.pin, undefined);
  assert.deepEqual(data.setup, {
    pinIsDefault: true,
    placeholderFields: ['whatsapp', 'instagram', 'address']
  });

  // depois de expirar, token não vale mais
  clock.advance(61 * 1000);
  await rejects(svc.adminData(login.token), 'UNAUTHORIZED');
});

test('admin: limite de tentativas de login bloqueia temporariamente', async () => {
  const { svc } = makeService({ loginLimit: 2 });
  await rejects(svc.adminLogin('1111', '9.9.9.9'), 'BAD_PIN');
  await rejects(svc.adminLogin('2222', '9.9.9.9'), 'BAD_PIN');
  await rejects(svc.adminLogin('1234', '9.9.9.9'), 'RATE_LIMIT');
  // outro IP não é afetado
  const login = await svc.adminLogin('1234', '8.8.8.8');
  assert.ok(login.token);
});

test('admin: status, bloqueios e efeito na disponibilidade pública', async () => {
  const { svc } = makeService();
  const token = (await svc.adminLogin('1234', 'ip')).token;
  const booked = (await svc.book(payload())).appointment;

  const done = await svc.adminSetStatus(token, booked.id, 'concluido');
  assert.equal(done.appointment.status, 'concluido');
  // concluído continua ocupando o horário
  let pub = await svc.getPublicState();
  assert.equal(pub.busy.length, 1);

  const canceled = await svc.adminSetStatus(token, booked.id, 'cancelado');
  assert.equal(canceled.appointment.status, 'cancelado');
  pub = await svc.getPublicState();
  assert.equal(pub.busy.length, 0);

  const blocked = await svc.adminAddBlock(token, { date: TOMORROW, start: '09:00', end: '10:00', reason: 'Compromisso' });
  assert.equal(blocked.block.reason, 'Compromisso');
  pub = await svc.getPublicState();
  assert.deepEqual(pub.busy, [{ date: TOMORROW, start: '09:00', end: '10:00' }]);
  await rejects(svc.book(payload({ start: '09:30' })), 'SLOT_TAKEN');

  const removed = await svc.adminRemoveBlock(token, blocked.block.id);
  assert.equal(removed.removed, blocked.block.id);
  assert.deepEqual((await svc.getPublicState()).busy, []);
  const ok = await svc.book(payload({ start: '09:00' }));
  assert.equal(ok.appointment.start, '09:00');

  await rejects(svc.adminSetStatus('invalido', booked.id, 'agendado'), 'UNAUTHORIZED');
});

test('admin: salvar configuração e trocar PIN; restaurar padrão', async () => {
  const { svc, storage } = makeService({ loginLimit: 50 });
  const token = (await svc.adminLogin('1234', 'ip')).token;

  const saved = await svc.adminSaveConfig(token, {
    whatsapp: '+55 (21) 97777-6666',
    openTime: '08:00',
    closeTime: '18:00',
    lunchStart: '12:00',
    lunchEnd: '13:00',
    workdays: [2, 3, 4, 5, 6, 0],
    pin: '98765'
  });
  assert.equal(saved.admin.config.whatsapp, '5521977776666');
  assert.equal(saved.admin.config.openTime, '08:00');
  assert.deepEqual(saved.admin.config.workdays, [2, 3, 4, 5, 6, 0]);
  assert.equal(saved.admin.config.pin, undefined);
  assert.equal(saved.public.config.openTime, '08:00');
  assert.equal(saved.admin.setup.pinIsDefault, false);
  assert.deepEqual(saved.admin.setup.placeholderFields, ['instagram', 'address']);

  // PIN antigo não entra mais; o novo sim
  await rejects(svc.adminLogin('1234', 'ip2'), 'BAD_PIN');
  const login2 = await svc.adminLogin('98765', 'ip2');
  assert.ok(login2.token);
  // o token antigo continua válido (mesmo segredo)
  assert.ok((await svc.adminData(token)).appointments);

  // sem novo PIN, o hash é preservado
  const rawBefore = (await storage.read()).data.config;
  const saved2 = await svc.adminSaveConfig(token, { instagram: '@novo_perfil' });
  const rawAfter = (await storage.read()).data.config;
  assert.equal(saved2.admin.config.instagram, '@novo_perfil');
  assert.equal(rawAfter.pinHash, rawBefore.pinHash);
  assert.equal(rawAfter.pinSalt, rawBefore.pinSalt);

  // PIN inválido é rejeitado sem gravar
  await rejects(svc.adminSaveConfig(token, { pin: '12' }), 'VALIDATION');
  // configuração inválida é rejeitada
  await rejects(svc.adminSaveConfig(token, { openTime: '20:00', closeTime: '18:00' }), 'VALIDATION');

  // restaurar padrão volta PIN 1234, horários e whatsapp
  const reset = await svc.adminResetConfig(token);
  assert.equal(reset.admin.config.whatsapp, '5511999999999');
  assert.equal(reset.admin.config.openTime, '09:00');
  assert.equal(reset.admin.setup.pinIsDefault, true);
  assert.deepEqual(reset.admin.setup.placeholderFields, ['whatsapp', 'instagram', 'address']);
  await rejects(svc.adminLogin('98765', 'ip3'), 'BAD_PIN');
  assert.ok((await svc.adminLogin('1234', 'ip3')).token);
});

test('admin: configuração nova reflete na disponibilidade (domingo passa a abrir)', async () => {
  const { svc } = makeService();
  const token = (await svc.adminLogin('1234', 'ip')).token;
  const sunday = '2026-03-08';
  assert.deepEqual(await svc.book(payload({ date: sunday })).catch((e) => e.code), 'VALIDATION');

  await svc.adminSaveConfig(token, { workdays: [0, 2, 3, 4, 5, 6], openTime: '08:00', closeTime: '19:00' });
  const res = await svc.book(payload({ date: sunday, start: '08:00' }));
  assert.equal(res.appointment.start, '08:00');
});

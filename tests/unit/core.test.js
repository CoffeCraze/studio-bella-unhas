'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../../shared/agenda-core.js');

/* Terça-feira, 06/01/2026, 10:00 em São Paulo (UTC-3) */
const NOW = Core.nowInfo(new Date('2026-01-06T13:00:00.000Z'), 'America/Sao_Paulo');
const TODAY = '2026-01-06'; // terça (dia de atendimento)
const TOMORROW = '2026-01-07'; // quarta

function baseState(overrides) {
  return Object.assign({ config: Core.normalizeConfig({}), appointments: [], blocks: [] }, overrides || {});
}

function makeAppt(overrides) {
  const state = baseState();
  return Core.createAppointment(state, Object.assign({
    serviceId: 'manicure-classica',
    date: TOMORROW,
    start: '09:00',
    clientName: 'Maria da Silva',
    clientPhone: '(11) 98888-7777',
    clientEmail: 'maria@example.com',
    notes: 'Unhas curtas'
  }, overrides || {}), NOW);
}

test('nowInfo respeita o fuso do studio', () => {
  assert.equal(NOW.dateISO, TODAY);
  assert.equal(NOW.minutes, 10 * 60);
  assert.equal(NOW.iso, '2026-01-06T13:00:00.000Z');
  // 22:30 em São Paulo ainda é o mesmo dia, embora em UTC já seja o dia seguinte
  const late = Core.nowInfo(new Date('2026-01-06T01:30:00.000Z'), 'America/Sao_Paulo');
  assert.equal(late.dateISO, '2026-01-05');
  assert.equal(late.minutes, 22 * 60 + 30);
});

test('datas e horários básicos', () => {
  assert.equal(Core.toMin('09:30'), 570);
  assert.equal(Core.fromMin(570), '09:30');
  assert.equal(Core.fromMin(1440), '24:00');
  assert.ok(Number.isNaN(Core.toMin('25:00')));
  assert.ok(Number.isNaN(Core.toMin('9h')));
  assert.equal(Core.isISO('2026-02-29'), false);
  assert.equal(Core.isISO('2028-02-29'), true);
  assert.equal(Core.addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(Core.formatDateLong('2026-01-06'), 'terça-feira, 6 de janeiro de 2026');
  assert.equal(Core.formatDateShort('2026-01-06'), '06/01/2026');
  assert.equal(Core.formatDuration(45), '45 min');
  assert.equal(Core.formatDuration(60), '1h');
  assert.equal(Core.formatDuration(105), '1h45');
  assert.equal(Core.money(90), 'R$ 90,00');
});

test('telefone: canonicaliza DDI, formata e valida', () => {
  assert.equal(Core.canonPhone('+55 (11) 98888-7777'), '11988887777');
  assert.equal(Core.canonPhone('(11) 3888-7777'), '1138887777');
  assert.equal(Core.formatPhone('5511988887777'), '(11) 98888-7777');
  assert.equal(Core.formatPhone('1138887777'), '(11) 3888-7777');
});

test('configuração: padrão, mesclagem e validações', () => {
  const cfg = Core.normalizeConfig({});
  assert.equal(cfg.openTime, '09:00');
  assert.deepEqual(cfg.workdays, [2, 3, 4, 5, 6]);
  assert.equal(cfg.whatsapp, '5511999999999');

  const changed = Core.mergeConfig(cfg, { openTime: '08:00', closeTime: '18:00', lunchStart: '12:00', lunchEnd: '13:00' });
  assert.equal(changed.openTime, '08:00');
  assert.equal(changed.whatsapp, cfg.whatsapp);

  assert.throws(() => Core.validateConfig(Object.assign({}, cfg, { whatsapp: '123' })), /WhatsApp/);
  assert.throws(() => Core.mergeConfig(cfg, { openTime: '19:00', closeTime: '18:00' }), /abertura/);
  assert.throws(() => Core.mergeConfig(cfg, { lunchStart: '11:00', lunchEnd: '10:00' }), /almoço/);
  assert.throws(() => Core.mergeConfig(cfg, { workdays: [] }), /pelo menos um dia/);
  assert.throws(() => Core.mergeConfig(cfg, { minNoticeMin: 999 }), /aviso mínimo/);
  assert.throws(() => Core.mergeConfig(cfg, { slotStep: -30 }), /intervalo entre horários/);
  assert.throws(() => Core.mergeConfig(cfg, { slotStep: 3 }), /intervalo entre horários/);
  assert.equal(Core.normalizeConfig({ slotStep: -10 }).slotStep, 30);
  assert.throws(() => Core.validatePin('12a'), /4 a 8/);
  assert.equal(Core.validatePin(' 4321 '), '4321');
});

test('serviços: 7 serviços com duração e preço', () => {
  const services = Core.getServices();
  assert.equal(services.length, 7);
  assert.equal(Core.getService('combo-maos-pes').duration, 105);
  assert.equal(Core.getService('combo-maos-pes').price, 90);
  assert.equal(Core.getService('inexistente'), null);
  // getService devolve cópia (não deixa alterar a tabela global)
  Core.getService('manicure-classica').price = 0;
  assert.equal(Core.getService('manicure-classica').price, 45);
});

test('disponibilidade: dias de atendimento, almoço, antecedência e duração', () => {
  const state = baseState();

  // domingo fechado
  assert.equal(Core.isWorkday(state.config, '2026-01-11'), false);
  assert.deepEqual(Core.getAvailableSlots(state, '2026-01-11', 'manicure-classica', NOW), []);

  // hoje (terça) às 10:00: antecedência de 30 min → primeiro horário 10:30
  const todaySlots = Core.getAvailableSlots(state, TODAY, 'manicure-classica', NOW);
  assert.equal(todaySlots[0], '10:30');
  assert.ok(!todaySlots.includes('10:00'));

  // amanhã: 09:00 é o primeiro; o almoço (12:00–13:00) bloqueia quem o sobrepõe
  const tomorrow = Core.getAvailableSlots(state, TOMORROW, 'manicure-classica', NOW);
  assert.equal(tomorrow[0], '09:00');
  assert.ok(tomorrow.includes('10:30')); // 10:30–11:15
  assert.ok(tomorrow.includes('11:00')); // 11:00–11:45 termina antes do almoço
  assert.ok(!tomorrow.includes('11:30')); // 11:30–12:15 sobrepõe o almoço
  assert.ok(tomorrow.includes('13:00'));
  assert.ok(tomorrow.includes('18:00')); // 18:00–18:45 cabe antes do fechamento
  assert.ok(!tomorrow.includes('18:30')); // 18:30–19:15 ultrapassa fechamento
});

test('disponibilidade: almoço e fechamento para serviços longos', () => {
  const state = baseState();
  // Combo 105 min: 09:00 termina 10:45 (ok); 10:00 termina 11:45 (ok); 10:30 termina 12:15 (não)
  const combo = Core.getAvailableSlots(state, TOMORROW, 'combo-maos-pes', NOW);
  assert.ok(combo.includes('09:00'));
  assert.ok(combo.includes('10:00'));
  assert.ok(!combo.includes('10:30'));
  assert.ok(combo.includes('13:00'));
  assert.ok(combo.includes('16:30')); // 16:30–18:15
  assert.ok(combo.includes('17:00')); // 17:00–18:45 ainda cabe antes das 19:00
  assert.ok(!combo.includes('17:30')); // 17:30–19:15 ultrapassa o fechamento
});

test('disponibilidade: agendamentos e bloqueios ocupam a agenda inteira do serviço', () => {
  const appt = makeAppt({ date: TOMORROW, start: '09:00', serviceId: 'combo-maos-pes' }); // 09:00–10:45
  const block = { id: 'bl_1', date: TOMORROW, start: '13:00', end: '14:00', reason: 'Médico' };
  const state = baseState({ appointments: [appt], blocks: [block] });

  const slots = Core.getAvailableSlots(state, TOMORROW, 'manicure-classica', NOW);
  assert.ok(!slots.includes('09:00'));
  assert.ok(!slots.includes('09:30'));
  assert.ok(!slots.includes('10:00'));
  assert.ok(!slots.includes('10:30')); // 10:30–11:15 sobrepõe até 10:45
  assert.ok(slots.includes('11:00'));
  assert.ok(!slots.includes('13:00')); // bloqueio
  assert.ok(!slots.includes('13:30')); // 13:30–14:15 sobrepõe bloqueio até 14:00
  assert.ok(slots.includes('14:00'));

  // cancelado libera o horário
  const canceled = Object.assign({}, appt, { status: 'cancelado' });
  const free = Core.getAvailableSlots(baseState({ appointments: [canceled], blocks: [block] }), TOMORROW, 'manicure-classica', NOW);
  assert.ok(free.includes('09:00'));
  // bloqueio continua valendo
  assert.ok(!free.includes('13:00'));
});

test('dayStatus e nextAvailableSlot', () => {
  const state = baseState();
  assert.equal(Core.dayStatus(state, '2026-01-04', 'manicure-classica', NOW), 'past');
  assert.equal(Core.dayStatus(state, '2026-01-11', 'manicure-classica', NOW), 'closed');
  assert.equal(Core.dayStatus(state, TOMORROW, 'manicure-classica', NOW), 'free');

  const fullDay = baseState({ blocks: [{ id: 'b', date: TOMORROW, start: '09:00', end: '19:00', reason: 'Folga' }] });
  assert.equal(Core.dayStatus(fullDay, TOMORROW, 'manicure-classica', NOW), 'full');

  // próximo horário: hoje às 10:00 → 10:30
  assert.deepEqual(Core.nextAvailableSlot(state, 'manicure-classica', TODAY, 5, NOW), { date: TODAY, time: '10:30' });
  // com hoje e amanhã lotados, pula para quinta
  const busyToday = [
    { id: 'a', date: TODAY, start: '10:00', end: '19:00', status: 'agendado' },
    { id: 'b', date: TOMORROW, start: '09:00', end: '19:00', status: 'agendado' }
  ];
  const next = Core.nextAvailableSlot(baseState({ appointments: busyToday }), 'manicure-classica', TODAY, 5, NOW);
  assert.deepEqual(next, { date: '2026-01-08', time: '09:00' });
});

test('createAppointment valida dados e gera protocolo', () => {
  const state = baseState();
  const appt = Core.createAppointment(state, {
    serviceId: 'esmaltacao-gel', date: TOMORROW, start: '09:00',
    clientName: '  Ana   Clara  ', clientPhone: '+55 11 97777-6666', clientEmail: 'ana@ex.com', notes: '  x  '
  }, NOW);
  assert.equal(appt.serviceName, 'Esmaltação em Gel');
  assert.equal(appt.duration, 90);
  assert.equal(appt.start, '09:00');
  assert.equal(appt.end, '10:30');
  assert.equal(appt.price, 95);
  assert.equal(appt.clientName, 'Ana Clara');
  assert.equal(appt.clientPhone, '11977776666');
  assert.equal(appt.status, 'agendado');
  assert.match(appt.protocol, /^BL-[A-Z2-9]{6}$/);
  assert.equal(appt.createdAt, NOW.iso);

  const bad = (patch, re) => assert.throws(() => Core.createAppointment(state, Object.assign({
    serviceId: 'manicure-classica', date: TOMORROW, start: '09:00', clientName: 'Ana Clara', clientPhone: '11977776666'
  }, patch), NOW), re);

  bad({ serviceId: 'x' }, /serviço válido/);
  bad({ date: '2026-02-30' }, /data válida/);
  bad({ start: '9h' }, /horário disponível/);
  bad({ clientName: 'Al' }, /nome completo/);
  bad({ clientPhone: '123' }, /WhatsApp válido/);
  bad({ clientEmail: 'invalido' }, /e-mail válido/);
  bad({ date: '2026-01-04' }, /datas passadas/);
  bad({ date: '2026-01-11' }, /não atende/);
  const slotTaken = (e) => e.code === 'SLOT_TAKEN';
  bad({ date: TODAY, start: '10:00' }, slotTaken); // antecedência mínima de 30 min
  bad({ date: TOMORROW, start: '11:30' }, slotTaken); // sobrepõe o almoço
  bad({ date: TOMORROW, start: '12:00' }, slotTaken);
  bad({ serviceId: 'combo-maos-pes', start: '17:30' }, /ultrapassa o fim/); // 17:30 + 105 min passa das 19:00
  bad({ date: TOMORROW, start: '09:15' }, slotTaken); // fora da grade de 30 min
});

test('createAppointment impede sobreposição e permite encaixe exato', () => {
  const existing = makeAppt({ start: '09:00', serviceId: 'manicure-classica' }); // 09:00–09:45
  const state = baseState({ appointments: [existing] });
  assert.throws(() => Core.createAppointment(state, {
    serviceId: 'pedicure-classica', date: TOMORROW, start: '09:30', clientName: 'Bia Souza', clientPhone: '11966665555'
  }, NOW), (e) => e.code === 'SLOT_TAKEN');

  // 10:00 começa depois do fim (09:45) e é aceito
  const next = Core.createAppointment(state, {
    serviceId: 'manicure-classica', date: TOMORROW, start: '10:00', clientName: 'Bia Souza', clientPhone: '11966665555'
  }, NOW);
  assert.equal(next.end, '10:45');
  // protocolo não repete o existente
  assert.notEqual(next.protocol, existing.protocol);
});

test('cancelamento pela cliente exige protocolo e agendamento futuro', () => {
  const appt = makeAppt();
  const state = baseState({ appointments: [appt] });
  assert.throws(() => Core.cancelByClient(state, appt.id, 'BL-XXXXXX', NOW), /Código de atendimento inválido/);
  assert.throws(() => Core.cancelByClient(state, 'ag_nao_existe', appt.protocol, NOW), /não encontrado/);
  // normaliza minúsculas e espaços
  const canceled = Core.cancelByClient(state, appt.id, ' ' + appt.protocol.toLowerCase() + ' ', NOW);
  assert.equal(canceled.status, 'cancelado');
  assert.equal(canceled.canceledAt, NOW.iso);
  assert.throws(() => Core.cancelByClient(state, appt.id, appt.protocol, NOW), /Apenas agendamentos em aberto/);

  // agendamento de hoje que já começou não pode ser cancelado
  const past = { id: 'ag_past', protocol: 'BL-AAAAAA', date: TODAY, start: '09:00', end: '09:45', status: 'agendado' };
  const st = baseState({ appointments: [past] });
  assert.throws(() => Core.cancelByClient(st, past.id, past.protocol, NOW), /futuros/);
});

test('status admin, bloqueios e remoção', () => {
  const appt = makeAppt();
  const state = baseState({ appointments: [appt] });
  const done = Core.setAppointmentStatus(state, appt.id, 'concluido', NOW);
  assert.equal(done.status, 'concluido');
  assert.equal(done.canceledAt, undefined);
  Core.setAppointmentStatus(state, appt.id, 'cancelado', NOW);
  assert.equal(appt.canceledAt, NOW.iso);
  assert.throws(() => Core.setAppointmentStatus(state, 'x', 'agendado', NOW), /não encontrado/);
  assert.throws(() => Core.setAppointmentStatus(state, appt.id, 'invalido', NOW), /Status inválido/);

  const block = Core.createBlock(state, { date: TOMORROW, start: '14:00', end: '15:30', reason: '  Curso  ' }, NOW);
  assert.equal(block.start, '14:00');
  assert.equal(block.end, '15:30');
  assert.equal(block.reason, 'Curso');
  assert.throws(() => Core.createBlock(state, { date: TOMORROW, start: '15:00', end: '14:00' }, NOW), /anterior/);
  assert.throws(() => Core.createBlock(state, { date: '2026-01-04', start: '09:00', end: '10:00' }, NOW), /passada/);
  state.blocks = [block];
  assert.throws(() => Core.removeBlock(state, 'outro'), /não encontrado/);
  assert.equal(Core.removeBlock(state, block.id), true);
  assert.equal(state.blocks.length, 0);
});

test('findAppointments busca por protocolo ou WhatsApp e ordena futuros primeiro', () => {
  const a1 = makeAppt({ date: TOMORROW, start: '09:00' });
  const a2 = makeAppt({ date: TOMORROW, start: '14:00', clientPhone: '11955554444', clientName: 'Outra Pessoa' });
  const a3 = makeAppt({ date: '2026-01-08', start: '10:00', clientName: 'Terceira Pessoa' });
  const state = baseState({ appointments: [a3, a2, a1] });

  assert.equal(Core.findAppointments(state, '', NOW).length, 0);
  assert.deepEqual(Core.findAppointments(state, a1.protocol.toLowerCase(), NOW).map((a) => a.id), [a1.id]);
  assert.deepEqual(Core.findAppointments(state, '(11) 98888-7777', NOW).map((a) => a.id), [a1.id, a3.id]);
  assert.deepEqual(Core.findAppointments(state, '11 95555-4444', NOW).map((a) => a.id), [a2.id]);
  assert.deepEqual(Core.findAppointments(state, '988887777', NOW).map((a) => a.id), [a1.id, a3.id]);
  assert.deepEqual(Core.findAppointments(state, '11', NOW), []);
  // ordenação: futuro mais próximo primeiro, depois o mais distante
  const all = Core.findAppointments(state, '988887777', NOW);
  assert.deepEqual(all.map((a) => a.id), [a1.id, a3.id]);
  // passado vem depois dos futuros, do mais recente para o mais antigo
  const past = [
    Object.assign({}, a1, { id: 'p1', date: '2026-01-05', start: '09:00' }),
    Object.assign({}, a1, { id: 'p2', date: '2026-01-03', start: '09:00' })
  ];
  const sorted = Core.findAppointments(baseState({ appointments: [past[1], a1, past[0]] }), '988887777', NOW);
  assert.deepEqual(sorted.map((a) => a.id), [a1.id, 'p1', 'p2']);
});

test('publicBusy não expõe dados pessoais e omite cancelados/passados', () => {
  const past = { id: 'ag_past', protocol: 'BL-PASSAD', date: TODAY, start: '09:00', end: '09:45', clientName: 'Passada', clientPhone: '11900000000', status: 'agendado' };
  const active = makeAppt({ date: TOMORROW, start: '09:00', clientName: 'Futura' });
  const canceled = makeAppt({ date: TOMORROW, start: '14:00', status: 'cancelado', clientName: 'Cancelada' });
  canceled.status = 'cancelado';
  const block = { id: 'b', date: '2026-01-08', start: '13:00', end: '14:00', reason: 'Particular' };
  const state = baseState({ appointments: [past, active, canceled], blocks: [block] });

  const busy = Core.publicBusy(state, NOW);
  assert.deepEqual(busy, [
    { date: TOMORROW, start: '09:00', end: '09:45' },
    { date: '2026-01-08', start: '13:00', end: '14:00' }
  ]);
  const raw = JSON.stringify(busy);
  assert.ok(!raw.includes('Futura'));
  assert.ok(!raw.includes('98888'));
  assert.ok(!raw.includes('Particular'));
});

test('link do WhatsApp', () => {
  const link = Core.buildWhatsAppLink(Core.normalizeConfig({}), 'Olá, tudo bem?');
  assert.equal(link, 'https://wa.me/5511999999999?text=Ol%C3%A1%2C%20tudo%20bem%3F');
});

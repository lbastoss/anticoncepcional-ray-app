import test from 'node:test';
import assert from 'node:assert/strict';
import { dayInfo, dayStatus, shouldRemind, monthSummary, packStartFromPill, addDays } from '../js/cycle.js';
import { brNow, message } from '../reminder/lib.js';

const s = { name: 'Raiany', time: '20:30', activeDays: 21, pauseDays: 7, packStart: '2026-11-01' };
const T = (h, m) => h * 60 + m;

test('ciclo 21+7: comprimidos, pausa e nova cartela', () => {
  assert.deepEqual(dayInfo('2026-11-01', s), { type: 'active', pill: 1, packStart: '2026-11-01', before: false });
  assert.equal(dayInfo('2026-11-21', s).pill, 21);
  assert.deepEqual(dayInfo('2026-11-22', s), { type: 'pause', pauseDay: 1, packStart: '2026-11-01', before: false });
  assert.equal(dayInfo('2026-11-28', s).pauseDay, 7);
  assert.deepEqual(dayInfo('2026-11-29', s), { type: 'active', pill: 1, packStart: '2026-11-29', before: false });
  // antes do início: ciclo continua para trás, mas não conta como esquecido
  assert.deepEqual(dayInfo('2026-10-31', s), { type: 'pause', pauseDay: 7, packStart: '2026-10-04', before: true });
  assert.equal(dayStatus('2026-10-20', s, {}, '2026-11-30', 0), 'before');
  assert.equal(dayStatus('2026-10-31', s, {}, '2026-11-30', 0), 'pause');
});

test('atravessa virada de ano e horário de verão sem erro', () => {
  const x = { ...s, packStart: '2026-12-20' };
  assert.equal(dayInfo('2027-01-09', x).pill, 21);
  assert.equal(dayInfo('2027-01-10', x).type, 'pause');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
});

test('contínuo 28+0 nunca pausa', () => {
  const c = { ...s, activeDays: 28, pauseDays: 0 };
  assert.equal(dayInfo('2026-11-29', c).pill, 1);
  assert.equal(dayInfo('2026-11-28', c).pill, 28);
});

test('"hoje é o comprimido n" define o início da cartela', () => {
  assert.equal(packStartFromPill('2026-11-30', 12), '2026-11-19');
  assert.equal(dayInfo('2026-11-30', { ...s, packStart: '2026-11-19' }).pill, 12);
});

test('status do dia e lembrete', () => {
  const today = '2026-11-30'; // comprimido 2 da 2ª cartela
  assert.equal(dayStatus(today, s, {}, today, T(20, 29)), 'pending');
  assert.equal(dayStatus(today, s, {}, today, T(20, 30)), 'late');
  assert.equal(dayStatus(today, s, { [today]: {} }, today, T(21, 0)), 'taken');
  assert.equal(dayStatus('2026-11-29', s, {}, today, 0), 'missed');
  assert.equal(dayStatus('2026-12-01', s, {}, today, 0), 'future');
  assert.equal(shouldRemind(s, {}, today, T(20, 45)), true);
  assert.equal(shouldRemind(s, { [today]: {} }, today, T(20, 45)), false);
  assert.equal(shouldRemind(s, {}, '2026-11-25', T(21, 0)), false, 'pausa não lembra');
});

test('resumo do mês', () => {
  const logs = { '2026-11-01': 1, '2026-11-02': 1, '2026-11-30': 1 };
  // novembro: ativos 1..21 + 29 (30 = hoje, já marcado)
  assert.deepEqual(monthSummary(2026, 10, s, logs, '2026-11-30'), { active: 23, taken: 3, missed: 20 });
  // outubro é todo anterior ao início: nada esquecido
  assert.deepEqual(monthSummary(2026, 9, s, {}, '2026-11-30'), { active: 0, taken: 0, missed: 0 });
});

test('fuso de Brasília no servidor (UTC)', () => {
  assert.deepEqual(brNow(new Date('2026-11-30T23:30:00Z')), { key: '2026-11-30', min: T(20, 30) });
  assert.deepEqual(brNow(new Date('2026-12-01T02:45:00Z')), { key: '2026-11-30', min: T(23, 45) });
});

test('começou a usar no meio da cartela: dias anteriores não contam como esquecidos', () => {
  const c = { ...s, activeDays: 28, pauseDays: 0, packStart: '2026-11-04', since: '2026-11-30' };
  assert.equal(dayInfo('2026-11-30', c).pill, 27);
  assert.equal(dayStatus('2026-11-29', c, {}, '2026-11-30', 0), 'before');
  assert.equal(dayStatus('2026-11-30', c, {}, '2026-11-30', T(20, 31)), 'late');
  assert.deepEqual(monthSummary(2026, 10, c, {}, '2026-11-30'), { active: 0, taken: 0, missed: 0 });
});

test('texto do lembrete', () => {
  assert.match(message('Raiany', 0).title, /Raiany, hora da pílula/);
  assert.match(message('Raiany', 75).body, /1h15/);
});

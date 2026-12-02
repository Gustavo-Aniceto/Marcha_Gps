import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBRL, formatBRL, fipeCents, parseBrDate, addDays, monthKey, monthLabel, shiftMonth, monthRange, expenseBreakdown, costPerKm,
         projectTotals, projectValue, modsOfStage, basePending, dynoGain, type Mod, type Expense } from '../carProject.ts';

test('parseBRL entende o jeito brasileiro de digitar', () => {
  assert.equal(parseBRL('1.234,56'), 123456);
  assert.equal(parseBRL('R$ 1.234,56'), 123456);
  assert.equal(parseBRL('1234'), 123400);
  assert.equal(parseBRL('1.234'), 123400);
  assert.equal(parseBRL('12.5'), 1250);
  assert.equal(parseBRL('0,5'), 50);
  assert.equal(parseBRL('89,9'), 8990);
  assert.equal(parseBRL('12.345.678'), 1234567800);
  assert.equal(parseBRL(''), null);
  assert.equal(parseBRL('abc'), null);
  assert.equal(parseBRL('1,2,3'), null);
  assert.equal(parseBRL('-5'), null);
});

test('formatBRL', () => {
  assert.equal(formatBRL(123456), 'R$ 1.234,56');
  assert.equal(formatBRL(0), 'R$ 0,00');
  assert.equal(formatBRL(5490000, true), 'R$ 54.900');
  assert.equal(formatBRL(1050, true), 'R$ 10,50');
  assert.equal(formatBRL(-2500), '-R$ 25,00');
});

test('preço FIPE vira centavos', () => {
  assert.equal(fipeCents('R$ 54.900,00'), 5490000);
  assert.equal(fipeCents(null), null);
});

test('datas: dd/mm, dd/mm/aaaa, impossíveis e futuro', () => {
  const today = new Date(2026, 11, 2);
  assert.equal(parseBrDate('1/12', today), '2026-12-01');
  assert.equal(parseBrDate('05/11/2026', today), '2026-11-05');
  assert.equal(parseBrDate('05/11/26', today), '2026-11-05');
  assert.equal(parseBrDate('31/02/2026', today), null);
  assert.equal(parseBrDate('25/12/2026', today), null);
  assert.equal(parseBrDate('oi', today), null);
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('meses', () => {
  assert.equal(monthKey('2026-12-02'), '2026-12');
  assert.equal(monthLabel('2026-03'), 'Março 2026');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.deepEqual(monthRange('2026-12'), { from: '2026-12-01', to: '2027-01-01' });
});

const ex = (kind: string, cents: number, km: number | null = null): Expense => ({ id: kind + cents, kind, amount_cents: cents, spent_on: '2026-12-01', km, note: null });

test('gastos por tipo, do maior pro menor', () => {
  const b = expenseBreakdown([ex('combustivel', 42000), ex('manutencao', 89000), ex('combustivel', 8000), ex('seguro', 53000)]);
  assert.equal(b.total, 192000);
  assert.deepEqual(b.rows.map((r) => r.kind), ['manutencao', 'seguro', 'combustivel']);
  assert.equal(b.rows[2].cents, 50000);
  assert.ok(Math.abs(b.rows.reduce((s, r) => s + r.share, 0) - 1) < 1e-9);
  assert.deepEqual(expenseBreakdown([]), { total: 0, rows: [] });
});

test('custo por km só com km suficiente (nada de velocidade, só distância)', () => {
  assert.equal(costPerKm([ex('combustivel', 10000, 1000)]), null);
  assert.equal(costPerKm([ex('combustivel', 10000, 1000), ex('combustivel', 10000, 1020)]), null);
  assert.equal(costPerKm([ex('combustivel', 10000, 1000), ex('combustivel', 10000, 1400)]), 50);
});

const mod = (o: Partial<Mod>): Mod => ({ id: Math.random().toString(), stage: 'rodas', title: 'Rodas', status: 'quero', planned_cents: 0, spent_cents: 0, shop: null, note: null, installed_on: null, ...o });

test('previsto x realizado', () => {
  const mods = [
    mod({ status: 'instalada', planned_cents: 480000, spent_cents: 465000 }),
    mod({ status: 'instalada', planned_cents: 100000, spent_cents: 130000 }),
    mod({ status: 'guardada', planned_cents: 300000, spent_cents: 200000 }),
    mod({ status: 'quero', planned_cents: 550000 }),
  ];
  const t = projectTotals(mods);
  assert.equal(t.planned, 1430000);
  assert.equal(t.spent, 795000);
  assert.equal(t.installedSpent, 595000);
  assert.equal(t.remaining, 100000 + 550000);   // só o que ainda não está no carro
  assert.equal(t.over, 30000);
  assert.equal(t.progress, 0.5);
  assert.deepEqual(t.counts, { quero: 1, guardada: 1, instalada: 2 });
  assert.equal(projectTotals([]).progress, 0);
});

test('valor real estimado = FIPE + o que foi gasto no que está instalado', () => {
  const mods = [mod({ status: 'instalada', spent_cents: 480000 }), mod({ status: 'guardada', spent_cents: 999999 })];
  assert.deepEqual(projectValue('R$ 54.900,00', mods), { fipe: 5490000, upgrades: 480000, total: 5970000 });
  assert.equal(projectValue(null, mods).total, null);
});

test('mods por fase: no carro primeiro, depois guardadas, depois o que quer', () => {
  const l = modsOfStage([mod({ title: 'B', status: 'quero' }), mod({ title: 'A', status: 'instalada' }), mod({ title: 'C', status: 'guardada' }), mod({ stage: 'motor' })], 'rodas');
  assert.deepEqual(l.map((m) => m.title), ['A', 'C', 'B']);
});

test('base: revisar e não sei viram pendência', () => {
  assert.deepEqual(basePending({ lataria: 'ok', suspensao: 'revisar', motor: 'nao_sei' }), ['Suspensão', 'Motor e vazamentos']);
  assert.deepEqual(basePending(null), []);
});

test('dinamômetro: antes x agora', () => {
  assert.equal(dynoGain([{ id: '1', measured_on: '2026-01-01', power_hp: 150, torque_kgfm: null, note: null }]), null);
  const g = dynoGain([
    { id: '2', measured_on: '2026-06-01', power_hp: 182, torque_kgfm: 24, note: null },
    { id: '1', measured_on: '2026-01-01', power_hp: 150, torque_kgfm: 20, note: null },
  ])!;
  assert.equal(g.hp, 32); assert.equal(g.pct, 21); assert.equal(g.before.id, '1');
});

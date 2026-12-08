import test from 'node:test';
import assert from 'node:assert/strict';
import { GAUGES, fraction, toneOf, fmt, dashLayout, updatePeaks, dashAlerts, arcPath, arcPoint, ticks } from '../liveDash.ts';
import { simCar } from '../obdSim.ts';
import { readLive, PIDS } from '../obd.ts';

test('fraction fica entre 0 e 1 e respeita a escala', () => {
  assert.equal(fraction(GAUGES.rpm, 0), 0);
  assert.equal(fraction(GAUGES.rpm, 4000), 0.5);
  assert.equal(fraction(GAUGES.rpm, 9999), 1);
  assert.equal(fraction(GAUGES.stft, 0), 0.5);
  assert.equal(fraction(GAUGES.coolantC, 20), 0);
  assert.equal(fraction(GAUGES.coolantC, NaN), 0);
});

test('toneOf: faixas de cor', () => {
  assert.equal(toneOf(GAUGES.coolantC, 55), 'cold');
  assert.equal(toneOf(GAUGES.coolantC, 90), 'ok');
  assert.equal(toneOf(GAUGES.coolantC, 104), 'warn');
  assert.equal(toneOf(GAUGES.coolantC, 112), 'bad');
  assert.equal(toneOf(GAUGES.rpm, 6500), 'bad');
  assert.equal(toneOf(GAUGES.batteryV, 11.5), 'bad');
  assert.equal(toneOf(GAUGES.batteryV, 14.4), 'ok');
  assert.equal(toneOf(GAUGES.batteryV, 15.4), 'bad');
  assert.equal(toneOf(GAUGES.fuelLevelPct, 8), 'bad');
  assert.equal(toneOf(GAUGES.stft, -0.8), 'ok');
  assert.equal(toneOf(GAUGES.coolantC, undefined), 'ok');
});

test('fmt usa vírgula e as casas certas', () => {
  assert.equal(fmt(GAUGES.batteryV, 14.4), '14,4');
  assert.equal(fmt(GAUGES.rpm, 936), '936');
  assert.equal(fmt(GAUGES.stft, -0.8), '-0,8');
  assert.equal(fmt(GAUGES.rpm, undefined), '–');
});

test('dashLayout: rotação no meio, até 4 relógios, o resto em números', () => {
  const l = dashLayout({ rpm: 900, coolantC: 83, batteryV: 14.4, fuelLevelPct: 50, loadPct: 30, throttlePct: 11, intakeC: 34, stft: 0, ltft: 3, mapKpa: 35 });
  assert.equal(l.main?.key, 'rpm');
  assert.deepEqual(l.dials.map((g) => g.key), ['coolantC', 'batteryV', 'fuelLevelPct', 'loadPct']);
  assert.deepEqual(l.tiles.map((g) => g.key), ['throttlePct', 'intakeC', 'stft', 'ltft', 'mapKpa']);
  const all = [l.main!, ...l.dials, ...l.tiles].map((g) => g.key);
  assert.equal(new Set(all).size, all.length);   // ninguém repetido
});

test('dashLayout sem rotação: o primeiro relógio vira o grande; sem nada, vazio', () => {
  const l = dashLayout({ coolantC: 80, batteryV: 12.6 });
  assert.equal(l.main?.key, 'coolantC');
  assert.deepEqual(l.dials.map((g) => g.key), ['batteryV']);
  assert.deepEqual(dashLayout({}), { main: null, dials: [], tiles: [] });
});

test('dashLayout: tudo que o carro informou aparece em algum lugar', () => {
  const live = { rpm: 1, coolantC: 1, oilC: 1, intakeC: 1, batteryV: 1, fuelLevelPct: 1, loadPct: 1, throttlePct: 1, stft: 1, ltft: 1, mapKpa: 1, mafGs: 1 };
  const l = dashLayout(live);
  const shown = new Set([l.main!.key, ...l.dials.map((g) => g.key), ...l.tiles.map((g) => g.key)]);
  assert.deepEqual([...shown].sort(), Object.keys(live).sort());
});

test('nenhum relógio de velocidade (regra da casa)', () => {
  assert.ok(!Object.keys(GAUGES).some((k) => /speed|kmh|velocidade/i.test(k)));
  assert.ok(!PIDS.some((p) => p.pid === 0x0d));
});

test('updatePeaks guarda maior rotação/água/carga e menor tensão', () => {
  let p = updatePeaks({}, { rpm: 900, coolantC: 80, batteryV: 14.4, loadPct: 30 });
  p = updatePeaks(p, { rpm: 3200, coolantC: 85, batteryV: 13.9, loadPct: 70 });
  p = updatePeaks(p, { rpm: 1500, coolantC: 84, batteryV: 14.2, loadPct: 20 });
  assert.deepEqual(p, { rpmMax: 3200, coolantMax: 85, batteryMin: 13.9, loadMax: 70 });
  assert.deepEqual(updatePeaks({ rpmMax: 5 }, {}), { rpmMax: 5 });
});

test('dashAlerts', () => {
  assert.equal(dashAlerts({ coolantC: 83, batteryV: 14.4, rpm: 900, fuelLevelPct: 50 }).length, 0);
  assert.equal(dashAlerts({ coolantC: 112 })[0].level, 'bad');
  assert.equal(dashAlerts({ coolantC: 102 })[0].level, 'warn');
  assert.equal(dashAlerts({ batteryV: 11.9, rpm: 1500 })[0].level, 'warn');
  assert.equal(dashAlerts({ batteryV: 12.0, rpm: 0 }).length, 0);   // motor desligado: 12 V é normal
  assert.equal(dashAlerts({ fuelLevelPct: 8 })[0].level, 'warn');
});

test('geometria: arco e marcas', () => {
  const [x0, y0] = arcPoint(100, 100, 50, 0);
  assert.ok(Math.abs(x0 - (100 + 50 * Math.cos((135 * Math.PI) / 180))) < 1e-9 && y0 > 100);
  assert.match(arcPath(100, 100, 50, 0, 1), /^M[\d.]+ [\d.]+ A50 50 0 1 1 [\d.]+ [\d.]+$/);
  assert.match(arcPath(100, 100, 50, 0, 0.3), /A50 50 0 0 1 /);
  assert.deepEqual(ticks(GAUGES.rpm).map((t) => t.label), ['0', '1', '2', '3', '4', '5', '6', '7', '8']);
  assert.deepEqual(ticks(GAUGES.coolantC).map((t) => t.label), ['40', '60', '80', '100', '120']);
  assert.deepEqual(ticks(GAUGES.stft).map((t) => t.label), ['-25', '0', '25']);
});

test('com o carro simulado: o painel monta e as leituras ficam dentro das escalas', async () => {
  const { send } = simCar();
  const live = await readLive(send);
  const l = dashLayout(live);
  assert.equal(l.main?.key, 'rpm');
  for (const g of [l.main!, ...l.dials, ...l.tiles]) {
    const v = live[g.key]!;
    assert.ok(v >= g.min && v <= g.max, `${g.key}=${v} fora de ${g.min}..${g.max}`);
  }
});

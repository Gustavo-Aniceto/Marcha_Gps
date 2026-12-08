import test from 'node:test';
import assert from 'node:assert/strict';
import { simCar } from '../obdSim.ts';
import { replyBytes, payload, decodeDtcs, dtcCode, decodeStatus, decodeVin, decodePid, decodeSupported, decodeReadiness, readSnapshot, reportText, initAdapter, clearCodes, describeDtc, type Send } from '../obd.ts';

test('replyBytes: limpa lixo, multi-quadro e erros', () => {
  assert.deepEqual(replyBytes('SEARCHING...\r41 0C 1A F8\r\r>'), [0x41, 0x0c, 0x1a, 0xf8]);
  assert.deepEqual(replyBytes('008\r0: 43 02 01 33\r1: 01 34 00 00\r>'), [0x43, 2, 1, 0x33, 1, 0x34, 0, 0]);
  assert.equal(replyBytes('NO DATA\r>'), null);
  assert.equal(replyBytes('UNABLE TO CONNECT\r>'), null);
  assert.equal(replyBytes('?'), null);
});

test('payload acha o cabeçalho', () => {
  assert.deepEqual(payload([0x41, 0x05, 0x7b], 1, 5), [0x7b]);
  assert.equal(payload([0x41, 0x05, 0x7b], 1, 6), null);
  assert.deepEqual(payload([0x43, 1, 0x33], 3), [1, 0x33]);
});

test('dtcCode e decodeDtcs', () => {
  assert.equal(dtcCode(0x01, 0x33), 'P0133');
  assert.equal(dtcCode(0x43, 0x00), 'C0300');
  assert.equal(dtcCode(0xc1, 0x00), 'U0100');
  assert.equal(dtcCode(0x91, 0x23), 'B1123');
  assert.equal(dtcCode(0, 0), null);
  assert.deepEqual(decodeDtcs([0x01, 0x33, 0, 0, 0, 0]), ['P0133']);
  // CAN com byte de quantidade na frente
  assert.deepEqual(decodeDtcs([2, 0x01, 0x33, 0x03, 0x00], 2), ['P0133', 'P0300']);
  // sem byte de quantidade
  assert.deepEqual(decodeDtcs([0x01, 0x33, 0x03, 0x00], 2), ['P0133', 'P0300']);
  assert.deepEqual(decodeDtcs([0, 0, 0, 0], 0), []);
});

test('status, PIDs e VIN', () => {
  assert.deepEqual(decodeStatus([0x82, 0, 0, 0]), { mil: true, count: 2 });
  assert.deepEqual(decodeStatus([0x00]), { mil: false, count: 0 });
  assert.equal(decodePid(0x05, [0x7b]), 83);
  assert.equal(decodePid(0x0c, [0x1a, 0xf8]), 1726);
  assert.equal(decodePid(0x42, [0x38, 0x92]), 14.5);
  assert.equal(decodePid(0x06, [0x80]), 0);
  assert.equal(decodePid(0x05, []), undefined);
  const vin = '9BWZZZ377VT004251';
  assert.equal(decodeVin([1, ...[...vin].map((c) => c.charCodeAt(0))]), vin);
  assert.equal(decodeVin([1, 2, 3]), null);
});

test('readSnapshot com carro simulado', async () => {
  const { send } = simCar({ dtcs: ['P0133', 'P0300'], pending: ['P0171'] });
  await initAdapter(send);
  const s = await readSnapshot(send);
  assert.equal(s.mil, true);
  assert.equal(s.count, 2);
  assert.deepEqual(s.stored, ['P0133', 'P0300']);
  assert.deepEqual(s.pending, ['P0171']);
  assert.equal(s.vin, '9BWZZZ377VT004251');
  assert.equal(s.live.coolantC, 83);
  assert.equal(s.live.rpm, 936);
  assert.equal(s.live.batteryV, 14.5);
  assert.equal(s.live.oilC, undefined);   // PID que o carro não tem
  assert.ok(s.supported.includes(0x0c) && s.supported.includes(0x42) && !s.supported.includes(0x5c));
  assert.equal(s.freeze?.code, 'P0133');
  assert.equal(s.freeze?.live.coolantC, 83);
});

test('nunca lê velocidade (010D)', async () => {
  const { send, sent } = simCar({ dtcs: ['P0300'] });
  await initAdapter(send); await readSnapshot(send);
  assert.ok(!sent.includes('010D'));
});

test('carro sem resposta e limpar códigos', async () => {
  await assert.rejects(initAdapter(simCar({ alive: false }).send), /obd_carro_sem_resposta/);
  assert.equal(await clearCodes(simCar().send), true);
  assert.equal(await clearCodes(async () => 'NO DATA\r>'), false);
});

test('describeDtc: conhecido, faixa e fabricante', () => {
  assert.equal(describeDtc('p0300').level, 'urgente');
  assert.match(describeDtc('P0420').title, /Catalisador/);
  assert.match(describeDtc('P0350').title, /Ignição/);
  assert.match(describeDtc('P1234').title, /fabricante/);
  assert.match(describeDtc('U0999').title, /Comunicação/);
});

test('só pergunta os PIDs que o carro aceita', async () => {
  const { send, sent } = simCar({ pids: { 0x05: [0x7b] } });
  await initAdapter(send); await readSnapshot(send);
  assert.ok(sent.includes('0105'));
  assert.ok(!sent.includes('010C') && !sent.includes('0142'));
  assert.ok(!sent.some((c) => c === '010D'));
});

test('máscara de PIDs e prontidão', () => {
  assert.deepEqual(decodeSupported(0, [0x80, 0x00, 0x00, 0x01]), [1, 32]);
  const ok = decodeReadiness([0x00, 0x07, 0xe5, 0x00]);
  assert.ok(ok.length >= 6 && ok.every((r) => r.ready));
  const nr = decodeReadiness([0x00, 0x47, 0xe5, 0x21]);
  assert.deepEqual(nr.filter((r) => !r.ready).map((r) => r.name), ['Componentes', 'Catalisador', 'Sonda lambda']);
  assert.deepEqual(decodeReadiness([0, 0x0f, 0, 0]), []);   // diesel: não mostra
});

test('relatório pro mecânico e sem códigos', async () => {
  const { send } = simCar({ dtcs: ['P0420'] });
  await initAdapter(send);
  const t = reportText('VW Gol', await readSnapshot(send), '08/12/2026', 81000);
  assert.match(t, /P0420 — Catalisador/);
  assert.match(t, /81000 km/);
  assert.doesNotMatch(t, /velocidade/i);
  const none = await readSnapshot(simCar().send);
  assert.equal(none.stored.length, 0);
  assert.equal(none.freeze, null);
});

test('tabela de códigos: sem repetidos e com título', () => {
  const src = require_text();
  const keys = [...src.matchAll(/^  ([PCBU][0-9A-F]{4}): \[/gm)].map((m) => m[1]);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.length >= 90);
  for (const k of keys) assert.ok(describeDtc(k).title.length > 3);
});
import { readFileSync } from 'node:fs';
function require_text() { return readFileSync(new URL('../obd.ts', import.meta.url), 'utf8'); }

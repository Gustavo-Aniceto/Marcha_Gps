import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PIX_KEY, brl, crc16, pixPayload } from '../pix.ts';

test('CRC16 bate com o valor de referência', () => {
  assert.equal(crc16('123456789'), '29B1');
});

test('código Pix do apoio: chave, valor e CRC conferem', () => {
  const p = pixPayload();
  assert.ok(p.startsWith('000201010211'));
  assert.ok(p.includes('br.gov.bcb.pix0136' + PIX_KEY));
  assert.ok(p.includes('540510.00'));
  assert.ok(p.includes('5802BR'));
  assert.ok(p.includes('5910MARCHA GPS'));
  assert.equal(p.slice(-8, -4), '6304');
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
});

test('nome e cidade saem sem acento e cabem no limite', () => {
  const p = pixPayload({ name: 'João da Açaí Muito Grande Mesmo Demais', city: 'São José dos Campos' });
  assert.ok(p.includes('5925JOAO DA ACAI MUITO GRANDE'));
  assert.ok(p.includes('6015SAO JOSE DOS CA'));
});

test('entradas inválidas dão erro', () => {
  assert.throws(() => pixPayload({ key: ' ' }));
  assert.throws(() => pixPayload({ amount: 0 }));
});

test('valor em reais', () => {
  assert.equal(brl(10), 'R$ 10,00');
});

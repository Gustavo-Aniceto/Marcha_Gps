import test from 'node:test';
import assert from 'node:assert/strict';
import { stepLabel, uploadPercent } from '../progress.ts';

test('porcentagem do envio', () => {
  assert.equal(uploadPercent(0, 100), 0);
  assert.equal(uploadPercent(50, 200), 25);
  assert.equal(uploadPercent(999, 1000), 99);   // nunca mostra 100 antes de acabar
  assert.equal(uploadPercent(1000, 1000), 100);
  assert.equal(uploadPercent(5, 0), 0);
  assert.equal(uploadPercent(-5, 10), 0);
  assert.equal(uploadPercent(20, 10), 100);
  assert.equal(uploadPercent(NaN, 10), 0);
});

test('etapa X de Y', () => {
  assert.equal(stepLabel(0, 3), 'etapa 1 de 3');
  assert.equal(stepLabel(2, 3), 'etapa 3 de 3');
  assert.equal(stepLabel(9, 3), 'etapa 3 de 3');
  assert.equal(stepLabel(0, 0), 'etapa 1 de 1');
});

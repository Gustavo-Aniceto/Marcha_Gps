import { test } from 'node:test';
import assert from 'node:assert/strict';
import { norm180, twistMove, twistStart } from '../twist.ts';

test('girar: só começa depois do limite e sem pulo', () => {
  const t = twistStart(10, 6);
  assert.equal(twistMove(t, 13), null);
  assert.equal(twistMove(t, 15), null);
  assert.equal(twistMove(t, 17), 0);   // passou de 6° (17 - 10 = 7): começa do zero
  assert.equal(twistMove(t, 27), 10);
  assert.equal(twistMove(t, 7), -10);  // voltando os dedos desfaz
});

test('girar: aguenta a volta do ângulo (179° -> -179° é só 2°)', () => {
  assert.equal(norm180(-179 - 179), 2);
  assert.equal(norm180(179 - -179), -2);
  const t = twistStart(170, 6);
  twistMove(t, 179);                    // +9: começou
  assert.equal(twistMove(t, -171), 10); // 179 -> -171 = +10 (e não -350)
});

test('girar: sentido anti-horário dá valor negativo', () => {
  const t = twistStart(0, 6);
  twistMove(t, -8);
  assert.equal(twistMove(t, -20), -12);
});

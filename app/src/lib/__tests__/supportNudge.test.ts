import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_NUDGE, NUDGE_MIN_OPENS, countOpen, parseNudge, shouldShowNudge } from '../supportNudge.ts';

const DAY = 86_400_000;
const now = Date.parse('2026-12-20T15:00:00-03:00');
const joined = new Date(now - 10 * DAY).toISOString();
const ready = { ...EMPTY_NUDGE, opens: NUDGE_MIN_OPENS };
const base = { state: ready, joinedAt: joined, now, tutorialDone: true, isSupporter: false };

test('conta nova não vê a sugestão', () => {
  assert.equal(shouldShowNudge({ ...base, joinedAt: new Date(now - 1 * DAY).toISOString() }), false);
});
test('pouco uso não mostra, uso de verdade mostra', () => {
  assert.equal(shouldShowNudge({ ...base, state: { ...ready, opens: NUDGE_MIN_OPENS - 1 } }), false);
  assert.equal(shouldShowNudge(base), true);
});
test('apoiador e tutorial pendente nunca veem', () => {
  assert.equal(shouldShowNudge({ ...base, isSupporter: true }), false);
  assert.equal(shouldShowNudge({ ...base, tutorialDone: false }), false);
});
test('"agora não" espera 21 dias; "não mostrar mais" é pra sempre', () => {
  assert.equal(shouldShowNudge({ ...base, state: { ...ready, lastShownAt: now - 5 * DAY } }), false);
  assert.equal(shouldShowNudge({ ...base, state: { ...ready, lastShownAt: now - 22 * DAY } }), true);
  assert.equal(shouldShowNudge({ ...base, state: { ...ready, never: true } }), false);
});
test('data de entrada ausente ou inválida não mostra', () => {
  assert.equal(shouldShowNudge({ ...base, joinedAt: null }), false);
  assert.equal(shouldShowNudge({ ...base, joinedAt: 'lixo' }), false);
});
test('abertura conta uma vez por dia', () => {
  const a = countOpen(EMPTY_NUDGE, now);
  assert.equal(a.opens, 1);
  assert.equal(countOpen(a, now + 3600_000).opens, 1);
  assert.equal(countOpen(a, now + DAY).opens, 2);
});
test('leitura do que foi guardado aguenta lixo', () => {
  assert.deepEqual(parseNudge(null), EMPTY_NUDGE);
  assert.deepEqual(parseNudge('{ruim'), EMPTY_NUDGE);
  assert.equal(parseNudge(JSON.stringify({ opens: 4, never: true })).never, true);
});

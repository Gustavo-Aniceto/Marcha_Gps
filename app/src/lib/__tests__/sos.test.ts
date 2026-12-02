import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goingText, shouldRefreshSos, sosAge, sosKindText, SOS_KINDS, SOS_REFRESH_MS } from '../sos.ts';

test('SOS: tipos iguais aos do banco', () => {
  assert.deepEqual(SOS_KINDS.map((k) => k.kind), ['batida', 'quebrou', 'ajuda']);
  assert.equal(sosKindText('quebrou'), 'O carro quebrou');
  assert.equal(sosKindText('xx'), 'Precisa de ajuda');
});

test('SOS: posição vai de novo só depois de 1 min e se mexeu', () => {
  assert.equal(shouldRefreshSos(null, { lat: 0, lon: 0 }, 0, 0), true);
  const last = { lat: 0, lon: 0, at: 1000 };
  assert.equal(shouldRefreshSos(last, { lat: 0, lon: 0 }, 1000 + SOS_REFRESH_MS, 50), true);
  assert.equal(shouldRefreshSos(last, { lat: 0, lon: 0 }, 1000 + SOS_REFRESH_MS, 10), false);
  assert.equal(shouldRefreshSos(last, { lat: 0, lon: 0 }, 2000, 500), false);
});

test('SOS: textos de tempo e de quem está indo', () => {
  const now = Date.UTC(2026, 11, 2, 12);
  assert.equal(sosAge(new Date(now - 20_000).toISOString(), now), 'agora');
  assert.equal(sosAge(new Date(now - 5 * 60_000).toISOString(), now), 'há 5 min');
  assert.equal(sosAge(new Date(now - 75 * 60_000).toISOString(), now), 'há 1 h 15 min');
  assert.equal(goingText([]), null);
  assert.equal(goingText(['a']), '@a está indo');
  assert.equal(goingText(['a', 'b']), '@a e @b estão indo');
  assert.equal(goingText(['a', 'b', 'c']), '@a e mais 2 estão indo');
});

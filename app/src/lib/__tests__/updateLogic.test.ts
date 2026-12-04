import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTry, isNewer, parseVersion, safeToReload } from '../updateLogic.ts';

const base = { hidden: false, idleMs: 60000, typing: false, game: false, navigating: false };

test('version.json: aceita commit e recusa lixo', () => {
  assert.equal(parseVersion({ v: '3b712c663e2e13eb0e05abeef3f58179df8aca9a' }), '3b712c663e2e');
  assert.equal(parseVersion({ v: '<script>' }), null);
  assert.equal(parseVersion(null), null);
  assert.equal(parseVersion({ v: 5 }), null);
});

test('versão nova só se for diferente e não for dev', () => {
  assert.equal(isNewer('aaa111bbb222', 'ccc333ddd444'), true);
  assert.equal(isNewer('aaa111bbb222', 'aaa111bbb222'), false);
  assert.equal(isNewer('dev', 'ccc333ddd444'), false);
  assert.equal(isNewer('aaa111bbb222', null), false);
});

test('momento seguro: segundo plano sempre; aberto só parado e sem risco', () => {
  assert.equal(safeToReload({ ...base, hidden: true, navigating: true, typing: true }), true);
  assert.equal(safeToReload(base), true);
  assert.equal(safeToReload({ ...base, idleMs: 3000 }), false);
  assert.equal(safeToReload({ ...base, typing: true }), false);
  assert.equal(safeToReload({ ...base, game: true }), false);
  assert.equal(safeToReload({ ...base, navigating: true }), false);
});

test('não tenta a mesma versão de novo em 10 min', () => {
  assert.equal(canTry(null, 'aaa', 1000), true);
  assert.equal(canTry({ v: 'aaa', at: 1000 }, 'aaa', 1000 + 60000), false);
  assert.equal(canTry({ v: 'aaa', at: 1000 }, 'aaa', 1000 + 11 * 60000), true);
  assert.equal(canTry({ v: 'aaa', at: 1000 }, 'bbb', 2000), true);
});

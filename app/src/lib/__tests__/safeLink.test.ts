import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeInternalLink } from '../safeLink.ts';

test('aceita só caminho interno', () => {
  assert.equal(safeInternalLink('/sos/abc'), '/sos/abc');
  assert.equal(safeInternalLink('/equipe/1?pedir=1'), '/equipe/1?pedir=1');
  assert.equal(safeInternalLink('/conta'), '/conta');
});
test('recusa endereço de fora e truques', () => {
  for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', 'evil.com', '', '/a\nb', '/a\\b', null, undefined, 42]) {
    assert.equal(safeInternalLink(bad as never), null, String(bad));
  }
  assert.equal(safeInternalLink('/' + 'a'.repeat(400)), null);
});

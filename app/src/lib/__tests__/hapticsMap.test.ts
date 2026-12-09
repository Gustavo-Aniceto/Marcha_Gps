import test from 'node:test';
import assert from 'node:assert/strict';
import { NATIVE_KIND, WEB_PATTERNS, patternMs, type HapticKind } from '../hapticsMap.ts';

test('todo tipo de vibração tem padrão no navegador e no nativo', () => {
  const kinds = Object.keys(WEB_PATTERNS) as HapticKind[];
  assert.deepEqual(kinds.sort(), (Object.keys(NATIVE_KIND) as HapticKind[]).sort());
});

test('nenhuma vibração passa de 300 ms (nunca segura o aparelho tremendo)', () => {
  for (const [k, p] of Object.entries(WEB_PATTERNS)) assert.ok(patternMs(p) <= 300, k);
});

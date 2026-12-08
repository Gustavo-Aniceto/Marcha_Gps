import test from 'node:test';
import assert from 'node:assert/strict';
import { LATEST_NOVIDADE, NOVIDADES, novidadesPendentes } from '../novidades.ts';

test('novidades: ids únicos, datas válidas, mais novo primeiro e rotas internas', () => {
  assert.equal(new Set(NOVIDADES.map((n) => n.id)).size, NOVIDADES.length);
  for (const n of NOVIDADES) {
    assert.match(n.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(n.id.startsWith(n.date), n.id);
    assert.ok(n.title.length >= 3 && n.text.length >= 20, n.id);
    if (n.link) assert.match(n.link, /^\/[a-z\-\/\[\]]+$/, n.id);
  }
  const dates = NOVIDADES.map((n) => n.date);
  assert.deepEqual([...dates].sort().reverse(), dates);
  assert.equal(LATEST_NOVIDADE, NOVIDADES[0].id);
});

test('novidades: mostra só o que a pessoa ainda não viu', () => {
  assert.equal(novidadesPendentes(LATEST_NOVIDADE).length, 0);
  assert.equal(novidadesPendentes(NOVIDADES[1].id).length, 1);
  assert.equal(novidadesPendentes(NOVIDADES[1].id)[0].id, NOVIDADES[0].id);
  assert.equal(novidadesPendentes(null).length, 3);        // primeira vez: as 3 mais recentes
  assert.equal(novidadesPendentes('id-que-nao-existe').length, 3);
  assert.equal(novidadesPendentes(NOVIDADES[NOVIDADES.length - 1].id).length, 5);   // no máximo 5 de uma vez
});

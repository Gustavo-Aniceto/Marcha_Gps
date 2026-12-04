import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, matchLocal, mergeSuggestions } from '../suggest.ts';
import type { SavedPlace } from '../savedPlaces.ts';

const sp = (id: string, name: string, kind: SavedPlace['kind'], lat = -23.5): SavedPlace =>
  ({ id, name, detail: null, lat, lon: -46.6, kind, created_at: '2026-12-01' });

test('fold tira acento e caixa', () => {
  assert.equal(fold('  Praça  da  SÉ '), 'praca da se');
});

test('menos de 2 letras não sugere', () => {
  assert.deepEqual(matchLocal('p', [sp('1', 'Posto', 'favorito')], []), []);
});

test('acha favorito sem acento e põe a etiqueta', () => {
  const r = matchLocal('praca', [sp('1', 'Praça da Sé', 'role')], []);
  assert.equal(r.length, 1);
  assert.equal(r[0].tag, 'Rolê');
});

test('começo do nome vem antes de meio do nome; favorito antes de recente', () => {
  const r = matchLocal('pos', [sp('1', 'Meu posto', 'favorito', -23.1), sp('2', 'Posto Shell', 'destino', -23.2)],
    [{ id: 'r', name: 'Posto Ipiranga', detail: '', lat: -23.3, lon: -46.6 }]);
  assert.deepEqual(r.map((x) => x.name), ['Posto Shell', 'Posto Ipiranga', 'Meu posto']);
});

test('limite de sugestões locais', () => {
  const many = Array.from({ length: 9 }, (_, i) => sp(String(i), `Bar ${i}`, 'favorito', -23 - i));
  assert.equal(matchLocal('bar', many, []).length, 4);
});

test('mescla sem repetir o mesmo lugar', () => {
  const local = matchLocal('pra', [sp('1', 'Praça da Sé', 'role')], []);
  const m = mergeSuggestions(local, [
    { id: 'x', name: 'Praça da Sé', detail: 'SP', lat: -23.5, lon: -46.6 },
    { id: 'y', name: 'Praça Roosevelt', detail: 'SP', lat: -23.55, lon: -46.65 },
  ]);
  assert.deepEqual(m.map((x) => x.name), ['Praça da Sé', 'Praça Roosevelt']);
});

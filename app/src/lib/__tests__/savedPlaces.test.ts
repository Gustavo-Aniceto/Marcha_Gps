import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, distanceText, filterSaved, findNearby, metersBetween, toPlace, type SavedPlace } from '../savedPlaces.ts';

const mk = (id: string, kind: SavedPlace['kind'], at: string, lat = -23.5, lon = -46.6): SavedPlace =>
  ({ id, name: id, detail: null, lat, lon, kind, created_at: at });

test('nome: espaços limpos e no máximo 60', () => {
  assert.equal(cleanName('  Posto   do  rolê  '), 'Posto do rolê');
  assert.equal(cleanName('x'.repeat(80)).length, 60);
});

test('filtro: rolê primeiro, depois destino, depois favorito; mais novo antes', () => {
  const l = [mk('a', 'favorito', '2026-12-01'), mk('b', 'role', '2026-12-02'), mk('c', 'role', '2026-12-03'), mk('d', 'destino', '2026-12-01')];
  assert.deepEqual(filterSaved(l, 'todos').map((x) => x.id), ['c', 'b', 'd', 'a']);
  assert.deepEqual(filterSaved(l, 'destino').map((x) => x.id), ['d']);
});

test('perto: acha salvo a menos de 40 m e ignora o longe', () => {
  const l = [mk('a', 'role', '2026-12-01', -23.55, -46.63)];
  assert.equal(findNearby(l, { lat: -23.55001, lon: -46.63001 })?.id, 'a');
  assert.equal(findNearby(l, { lat: -23.56, lon: -46.63 }), null);
  assert.ok(metersBetween({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }) > 110000);
});

test('vira Place da busca, pronto pra rota', () => {
  const p = toPlace({ ...mk('x', 'role', '2026-12-01'), name: 'Royal Club', detail: 'Faria Lima' });
  assert.equal(p.id, 'saved:x'); assert.equal(p.name, 'Royal Club'); assert.equal(p.detail, 'Faria Lima');
  assert.equal(toPlace(mk('y', 'destino', '2026-12-01')).detail, 'Destino');
});

test('distância em texto', () => {
  assert.equal(distanceText(850), '850 m');
  assert.equal(distanceText(1500), '1,5 km');
  assert.equal(distanceText(25000), '25 km');
});

test('casa e trabalho vêm antes dos rolês', () => {
  const l = [mk('r', 'role', '2026-12-03'), mk('t', 'trabalho', '2026-12-01'), mk('c', 'casa', '2026-12-01'), mk('f', 'favorito', '2026-12-04')];
  assert.deepEqual(filterSaved(l, 'todos').map((x) => x.id), ['c', 't', 'r', 'f']);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addStop, googleMapsUrl, MAX_STOPS, moveStop, removeStop, stopLabel, wazeUrl, type Stop } from '../trip.ts';

const a: Stop = { id: 'a', name: 'Posto', lat: -23.5, lon: -46.6 };
const b: Stop = { id: 'b', name: 'Oficina', lat: -23.51, lon: -46.61 };
const c: Stop = { id: 'c', name: 'Encontro', lat: -23.523456789, lon: -46.62 };

test('paradas: põe no fim, sem repetir, até o máximo', () => {
  assert.deepEqual(addStop([a], b).map((s) => s.id), ['a', 'b']);
  assert.deepEqual(addStop([a, b], a).map((s) => s.id), ['a', 'b']);
  const many = Array.from({ length: MAX_STOPS }, (_, i) => ({ ...a, id: String(i) }));
  assert.equal(addStop(many, c).length, MAX_STOPS);
});

test('paradas: tira e muda a ordem', () => {
  assert.deepEqual(removeStop([a, b, c], 1).map((s) => s.id), ['a', 'c']);
  assert.deepEqual(moveStop([a, b, c], 2, -1).map((s) => s.id), ['a', 'c', 'b']);
  assert.deepEqual(moveStop([a, b, c], 0, -1).map((s) => s.id), ['a', 'b', 'c'], 'primeira não sobe');
  assert.deepEqual(moveStop([a, b, c], 2, 1).map((s) => s.id), ['a', 'b', 'c'], 'última não desce');
});

test('Waze abre navegando até UM destino', () => {
  assert.equal(wazeUrl(c), 'https://waze.com/ul?ll=-23.523457%2C-46.62&navigate=yes&zoom=17');
});

test('Google Maps abre com todas as paradas na ordem', () => {
  const u = new URL(googleMapsUrl([a, b, c], { lat: -23.4, lon: -46.5 })!);
  assert.equal(u.searchParams.get('destination'), '-23.523457,-46.62');
  assert.equal(u.searchParams.get('waypoints'), '-23.5,-46.6|-23.51,-46.61');
  assert.equal(u.searchParams.get('origin'), '-23.4,-46.5');
  assert.equal(u.searchParams.get('travelmode'), 'driving');
  assert.equal(new URL(googleMapsUrl([a])!).searchParams.get('waypoints'), null);
  assert.equal(googleMapsUrl([]), null);
});

test('rótulo da parada', () => {
  assert.equal(stopLabel(0, 1), null);
  assert.equal(stopLabel(0, 3), 'Parada 1 de 3');
  assert.equal(stopLabel(5, 3), 'Parada 3 de 3');
});

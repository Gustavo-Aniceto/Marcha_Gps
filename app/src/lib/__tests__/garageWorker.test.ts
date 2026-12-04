import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, blockedCells, findPath, newWorker, ACTION_OF } from '../garageWorker.ts';
import { MAX_ITEMS, cellsOf, placeError, starterItems, type GarageItem } from '../garageBoard.ts';

const it = (kind: GarageItem['kind'], x: number, y: number, rot: 0 | 1 = 0): GarageItem => ({ id: `${kind}${x}${y}`, kind, x, y, rot, car_id: kind === 'car' ? 'c1' : null });

test('oficina de partida cabe no tabuleiro e tem o carro', () => {
  const items = starterItems('c1');
  assert.ok(items.length <= MAX_ITEMS);
  const placed: GarageItem[] = [];
  for (const i of items) { assert.equal(placeError(placed, i), null, `${i.kind} ${i.x},${i.y}`); placed.push(i); }
  assert.ok(items.some((i) => i.kind === 'car' && i.car_id === 'c1'));
});

test('caminho contorna peças e acha o destino', () => {
  const blocked = blockedCells([it('toolbox', 1, 0), it('toolbox', 1, 1)]);
  const p = findPath(blocked, [0, 0], [2, 0]);
  assert.ok(p && p.length > 2);
  assert.ok(p.every(([x, y]) => !blocked.has(`${x},${y}`)));
  assert.equal(findPath(new Set(['1,0', '0,1']), [0, 0], [5, 5]), null);
});

test('o mecânico anda, nunca pisa numa peça e faz a ação ao chegar', () => {
  const items = starterItems('c1');
  const blocked = blockedCells(items);
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  let w = newWorker(items)!;
  const acted = new Set<string>();
  for (let i = 0; i < 60 * 90; i++) {
    w = advance(w, 1 / 30, items, rnd);
    assert.ok(!blocked.has(`${Math.floor(w.x)},${Math.floor(w.y)}`), `pisou em peça ${w.x},${w.y}`);
    if (w.action) acted.add(w.action);
  }
  assert.ok(acted.has('polir'), 'mexeu no carro');
  assert.ok(acted.size >= 4, `só fez ${[...acted]}`);
});

test('toda peça tem ação', () => {
  for (const k of ['car', 'lift', 'toolbox', 'tires', 'parts', 'shelf', 'fridge', 'neon', 'plant', 'flag'] as const) assert.ok(ACTION_OF[k]);
  assert.equal(cellsOf(it('car', 1, 1)).length, 4);
});

test('sem peças ou sem lugar livre não trava', () => {
  let w = newWorker([])!;
  for (let i = 0; i < 100; i++) w = advance(w, 0.1, [], () => 0.5);
  assert.ok(Number.isFinite(w.x));
});

test('oficina de partida com 1 a 5 carros: todos cabem, sem bater, e o mecânico anda', () => {
  for (let n = 1; n <= 5; n++) {
    const ids = Array.from({ length: n }, (_, k) => `c${k + 1}`);
    const items = starterItems(ids);
    assert.ok(items.length <= MAX_ITEMS, `${n} carros: ${items.length} peças`);
    const placed: GarageItem[] = [];
    for (const i of items) { assert.equal(placeError(placed, i), null, `${n} carros: ${i.kind} ${i.x},${i.y}`); placed.push(i); }
    for (const id of ids) assert.equal(items.filter((i) => i.kind === 'car' && i.car_id === id).length, 1);
    const blocked = blockedCells(items);
    let seed = 3; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    let w = newWorker(items)!;
    assert.ok(w, `${n} carros: sem mecânico`);
    for (let k = 0; k < 30 * 60; k++) {
      w = advance(w, 1 / 30, items, rnd);
      assert.ok(!blocked.has(`${Math.floor(w.x)},${Math.floor(w.y)}`), `${n} carros: pisou em peça`);
    }
  }
});

test('mais de 5 carros: só os 5 primeiros entram', () => {
  assert.equal(starterItems(['a', 'b', 'c', 'd', 'e', 'f']).filter((i) => i.kind === 'car').length, 5);
});

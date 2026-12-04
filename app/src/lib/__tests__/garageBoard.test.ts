import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellsOf, placeError, rotated, firstFree, carMatrix, CAR_SCALE, project, drawOrder, itemAt, toPayload, movedBy, MAX_ITEMS, type GarageItem } from '../garageBoard.ts';

const it = (kind: GarageItem['kind'], x: number, y: number, rot: 0 | 1 = 0, id = `${kind}${x}${y}`): GarageItem => ({ id, kind, x, y, rot, car_id: kind === 'car' ? 'c1' : null });

test('carro e elevador ocupam 2x2 casas, o resto 1', () => {
  assert.deepEqual(cellsOf(it('car', 2, 3, 0)), [[2, 3], [3, 3], [2, 4], [3, 4]]);
  assert.deepEqual(cellsOf(it('lift', 2, 3, 1)), [[2, 3], [3, 3], [2, 4], [3, 4]]);
  assert.deepEqual(cellsOf(it('toolbox', 5, 5)), [[5, 5]]);
});

test('não passa da borda', () => {
  assert.equal(placeError([], it('car', 9, 0, 0)), 'fora');
  assert.equal(placeError([], it('car', 8, 0, 0)), null);
  assert.equal(placeError([], it('lift', 9, 4, 0)), 'fora');
  assert.equal(placeError([], it('lift', 8, 8, 0)), null);
  assert.equal(placeError([], it('lift', 0, 9, 1)), 'fora');
  assert.equal(placeError([], it('plant', 9, 9)), null);
});

test('carro pode ficar em cima do elevador; ferramenta e carro não se sobrepõem', () => {
  const lift = it('lift', 2, 2);
  assert.equal(placeError([lift], it('car', 2, 2)), null);
  assert.equal(placeError([lift], it('toolbox', 3, 2)), 'ocupado');
  assert.equal(placeError([it('toolbox', 3, 2)], it('car', 2, 2)), 'ocupado');
  assert.equal(placeError([lift], it('lift', 3, 2)), 'ocupado');
  assert.equal(placeError([it('car', 2, 2)], it('car', 3, 2, 0, 'outro')), 'ocupado');
});

test('mover o próprio item não conflita com ele mesmo', () => {
  const car = it('car', 2, 2);
  assert.equal(placeError([car], { ...car, x: 3 }), null);
});

test('limite de 40 peças', () => {
  const many = Array.from({ length: MAX_ITEMS }, (_, i) => it('plant', i % 10, Math.floor(i / 10)));
  assert.equal(placeError(many, it('plant', 9, 9, 0, 'novo')), 'cheio');
});

test('girar: a área é quadrada, então só vira a frente; não gira se bater', () => {
  const car = it('car', 8, 8, 0);
  const r = rotated([car], car)!;
  assert.equal(r.rot, 1); assert.deepEqual([r.x, r.y], [8, 8]);
  assert.equal(rotated([car], r)!.rot, 0);
});

test('firstFree acha lugar livre e para quando lota', () => {
  const p = firstFree([], 'car')!;
  assert.ok(placeError([], { id: '_', kind: 'car', ...p }) === null);
  const full: GarageItem[] = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) full.push(it('plant', x, y));
  assert.equal(full.length, MAX_ITEMS);
  assert.equal(firstFree(full, 'car'), null);   // lotou: 40 peças
});

test('matriz do carro: frente, traseira e lado caem nas casas certas (rot 0 e 1)', () => {
  const apply = (m: number[], lx: number, ly: number) => ({ x: m[0] * lx + m[2] * ly + m[4], y: m[1] * lx + m[3] * ly + m[5] });
  const near = (p: { x: number; y: number }, q: { x: number; y: number }) => { assert.ok(Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9, `${JSON.stringify(p)} != ${JSON.stringify(q)}`); };
  const d = 32 * CAR_SCALE;                    // 32 unidades do desenho, em casas
  const m0 = carMatrix({ x: 3, y: 4, rot: 0 }); // área 2x2: meio em (4,5)
  near(apply(m0, 0, 0), project(4, 5));
  near(apply(m0, 0, -32), project(4 + d, 5));   // frente → +x
  near(apply(m0, 0, 32), project(4 - d, 5));    // traseira
  near(apply(m0, 32, 0), project(4, 5 + d));    // lado direito → +y
  const m1 = carMatrix({ x: 3, y: 4, rot: 1 });
  near(apply(m1, 0, -32), project(4, 5 + d));   // frente → +y
  near(apply(m1, 0, 32), project(4, 5 - d));
  near(apply(m1, 32, 0), project(4 - d, 5));    // lado direito → -x
  near(apply(carMatrix({ x: 3, y: 4, rot: 0 }, 12), 0, 0), { ...project(4, 5), y: project(4, 5).y - 12 }); // subiu no elevador
  assert.ok(2 * 21 * CAR_SCALE < 2.5, 'a maior picape não passa muito das 2 casas');
});

test('ordem de desenho: de trás pra frente, elevador antes do carro', () => {
  const lift = it('lift', 2, 2), car = it('car', 2, 2), tb = it('toolbox', 0, 0), plant = it('plant', 8, 8);
  assert.deepEqual(drawOrder([plant, car, lift, tb]).map((i) => i.kind), ['toolbox', 'lift', 'car', 'plant']);
});

test('itemAt devolve o carro quando está em cima do elevador', () => {
  assert.equal(itemAt([it('lift', 2, 2), it('car', 2, 2)], 3, 2)?.kind, 'car');
  assert.equal(itemAt([it('lift', 2, 2)], 2, 2)?.kind, 'lift');
  assert.equal(itemAt([], 1, 1), null);
});

test('payload leva só o que o banco quer', () => {
  assert.deepEqual(toPayload([it('car', 1, 2, 1), it('plant', 5, 5)]), [{ kind: 'car', x: 1, y: 2, rot: 1, car_id: 'c1' }, { kind: 'plant', x: 5, y: 5, rot: 0 }]);
});

test('setas: anda uma casa, para na borda e nas peças', () => {
  const car = it('car', 4, 4, 0);
  const r = movedBy([car], car, 0, -1);
  assert.ok('item' in r && r.item.y === 3);
  assert.deepEqual(movedBy([car], it('car', 8, 0, 0), 1, 0), { error: 'fora' });
  const box = it('toolbox', 6, 4);
  assert.deepEqual(movedBy([car, box], car, 1, 0), { error: 'ocupado' });
  const lift = it('lift', 4, 4, 0);
  const low = it('car', 4, 5, 0);
  assert.ok('item' in movedBy([low, lift], low, 0, -1)); // carro pode subir no elevador
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caseShape, houseShape, iso, isoBox, shade } from '../isoShape.ts';

test('iso: subir (z) sobe na tela; x vai pra direita-baixo e y pra esquerda-baixo', () => {
  const o: [number, number] = [50, 50];
  assert.ok(iso(o, 10, 0, 0, 1)[1] < iso(o, 10, 0, 0, 0)[1]);
  const x = iso(o, 10, 1, 0, 0), y = iso(o, 10, 0, 1, 0);
  assert.ok(x[0] > 50 && x[1] > 50 && y[0] < 50 && y[1] > 50);
});

test('shade escurece e clareia sem estourar', () => {
  assert.equal(shade('#C9EE62', 1), '#C9EE62');
  assert.notEqual(shade('#C9EE62', 0.5), '#C9EE62');
  assert.equal(shade('#000000', 0.5), '#000000');
  assert.equal(shade('#FFFFFF', 1.5), '#FFFFFF');
  assert.match(shade('#4C8DFF', 0.6), /^#[0-9A-F]{6}$/);
});

test('caixa: 3 faces visíveis com 4 pontos e luz mais forte no topo que nos lados', () => {
  const b = isoBox([32, 40], 20, { x0: 0, x1: 1, y0: 0, y1: 1, z0: 0, z1: 1 }, '#808080');
  for (const f of [b.top, b.left, b.right]) assert.equal(f.points.split(' ').length, 4);
  const lum = (h: string) => parseInt(h.slice(1, 3), 16);
  assert.ok(lum(b.top.fill) > lum(b.left.fill) && lum(b.left.fill) > lum(b.right.fill));
});

test('casa e maleta cabem no quadro de 64x58 do pino', () => {
  const all = (s: Record<string, unknown>): number[][] => Object.values(s).flatMap((v) => {
    if (v && typeof v === 'object' && 'points' in (v as object)) return [(v as { points: string }).points.split(' ').map(Number.parseFloat)];
    if (v && typeof v === 'object') return all(v as Record<string, unknown>);
    return [];
  });
  void all;
  const nums = (s: string) => s.split(/[ ,]/).filter(Boolean).map(Number);
  const h = houseShape([29.5, 29.7], 14.5, '#C9EE62', '#E8604C', '#222');
  const faces = [h.body.left, h.body.right, h.roofLeft, h.roofGableR, h.door];
  for (const f of faces) { const n = nums(f.points); for (let i = 0; i < n.length; i += 2) { assert.ok(n[i] >= 0 && n[i] <= 64, `x ${n[i]}`); assert.ok(n[i + 1] >= 0 && n[i + 1] <= 58, `y ${n[i + 1]}`); } }
  const c = caseShape([24.6, 26.2], 19, '#4C8DFF', '#C9EE62');
  for (const f of [c.body.top, c.body.left, c.body.right, c.lock, c.band]) { const n = nums(f.points); for (let i = 0; i < n.length; i += 2) { assert.ok(n[i] >= 0 && n[i] <= 64, `x ${n[i]}`); assert.ok(n[i + 1] >= 0 && n[i + 1] <= 58, `y ${n[i + 1]}`); } }
});

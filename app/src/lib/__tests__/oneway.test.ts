import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestSegments, onewayHeading, overpassQuery, parseOverpass, tileBox, tileOf } from '../oneway.ts';

// rua de mão única indo pro norte (lon fixa), de -23.5000 a -23.5020
const north = { pts: [[-23.5, -46.6], [-23.502 + 0.004, -46.6]] as [number, number][] };
const body = { elements: [
  { type: 'way', tags: { highway: 'residential', oneway: 'yes' }, geometry: [{ lat: -23.5, lon: -46.6 }, { lat: -23.498, lon: -46.6 }] },
  { type: 'way', tags: { highway: 'residential', oneway: '-1' }, geometry: [{ lat: -23.5, lon: -46.61 }, { lat: -23.498, lon: -46.61 }] },
  { type: 'way', tags: { highway: 'residential', oneway: 'no' }, geometry: [{ lat: -23.5, lon: -46.62 }, { lat: -23.498, lon: -46.62 }] },
  { type: 'way', tags: { highway: 'residential' }, geometry: [{ lat: -23.5 }] },
  { type: 'node' },
] };

test('lê o Overpass: inverte oneway=-1 e ignora oneway=no e lixo', () => {
  const w = parseOverpass(body);
  assert.equal(w.length, 2);
  assert.deepEqual(w[0].pts[0], [-23.5, -46.6]);
  assert.deepEqual(w[1].pts[0], [-23.498, -46.61]); // ficou ao contrário
  assert.deepEqual(parseOverpass(null), []);
});

test('quadradinho: chave e caixa batem', () => {
  const t = tileOf(-23.5, -46.6);
  const b = tileBox(t.key)!;
  assert.ok(b.south <= -23.5 && -23.5 < b.north && b.west <= -46.6 && -46.6 < b.east);
  assert.equal(tileBox('lixo'), null);
  assert.match(overpassQuery(t.key)!, /out geom/);
});

test('rua pra norte: carro parado sem direção vira pra norte', () => {
  const ways = [north];
  const h = onewayHeading(ways, { lat: -23.4995, lon: -46.6, heading: null });
  assert.ok(h != null && (h < 5 || h > 355), String(h));
});

test('carro de ré (GPS devagar apontando sul) vira pra norte', () => {
  const h = onewayHeading([north], { lat: -23.4995, lon: -46.6, heading: 180, speed: 1 });
  assert.ok(h != null && (h < 5 || h > 355), String(h));
});

test('rápido e perpendicular (outra rua): fica com o GPS', () => {
  assert.equal(onewayHeading([north], { lat: -23.4995, lon: -46.6, heading: 90, speed: 12 }), 90);
});

test('longe da rua: não mexe', () => {
  assert.equal(onewayHeading([north], { lat: -23.4995, lon: -46.601, heading: 270, speed: 0 }), 270);
  assert.deepEqual(nearestSegments([north], -23.4995, -46.601), []);
});

test('sem dados: devolve o que veio', () => {
  assert.equal(onewayHeading([], { lat: 0, lon: 0, heading: 42 }), 42);
});

test('cruzamento: escolhe o trecho que combina com o GPS', () => {
  const leste = { pts: [[-23.4995, -46.6003], [-23.4995, -46.5997]] as [number, number][] };
  const h = onewayHeading([north, leste], { lat: -23.4995, lon: -46.6, heading: 80, speed: 0 });
  assert.ok(h != null && h > 80 && h < 100, String(h));
});

import { OnewayIndex } from '../onewayData.ts';

test('índice: baixa o quadradinho, usa na direção e não repete o pedido', async () => {
  let calls = 0;
  const fake = (async () => {
    calls++;
    return { ok: true, json: async () => ({ elements: [{ type: 'way', tags: { oneway: 'yes' }, geometry: [{ lat: -23.5, lon: -46.6 }, { lat: -23.498, lon: -46.6 }] }] }) };
  }) as unknown as typeof fetch;
  const idx = new OnewayIndex(fake);
  assert.equal(idx.fix({ lat: -23.4995, lon: -46.6, heading: null }), null); // ainda baixando
  await new Promise((r) => setTimeout(r, 20));
  const h = idx.fix({ lat: -23.4995, lon: -46.6, heading: null });
  assert.ok(h != null && (h < 5 || h > 355));
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(calls <= 4, `pedidos: ${calls}`); // quadradinho + no máximo 3 vizinhos da borda (ponto no canto)
});

test('índice: servidor fora não derruba nada', async () => {
  const idx = new OnewayIndex((async () => { throw new Error('rede'); }) as unknown as typeof fetch);
  assert.equal(idx.fix({ lat: -23.4995, lon: -46.6, heading: 77 }), 77);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(idx.fix({ lat: -23.4995, lon: -46.6, heading: 77 }), 77);
});

test('carro dos outros (sem velocidade): atravessando a rua não vira; de ré na mesma linha vira', () => {
  assert.equal(onewayHeading([north], { lat: -23.4995, lon: -46.6, heading: 90 }), 90);
  const h = onewayHeading([north], { lat: -23.4995, lon: -46.6, heading: 190 });
  assert.ok(h != null && (h < 5 || h > 355));
});

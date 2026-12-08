import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaceText } from '../placeParse.ts';

test('coordenadas com ponto ou vírgula decimal', () => {
  assert.deepEqual(parsePlaceText('-23.5505, -46.6333'), { id: 'coord:-23.5505,-46.6333', name: 'Ponto no mapa', detail: '-23,55050 · -46,63330', lat: -23.5505, lon: -46.6333 });
  assert.equal(parsePlaceText('-23,5505 -46,6333')?.lat, -23.5505);
  assert.equal(parsePlaceText('-23.5505 -46.6333')?.lon, -46.6333);
});

test('número solto, número de casa e dois números inteiros não viram coordenada', () => {
  assert.equal(parsePlaceText('Rua 25 de Março 123'), null);
  assert.equal(parsePlaceText('12, 34'), null);
  assert.equal(parsePlaceText('1234567'), null);
  assert.equal(parsePlaceText('40.7128, -74.0060'), null); // Nova York: fora do Brasil, deixa a busca normal tratar
  assert.equal(parsePlaceText('Avenida Paulista'), null);
  assert.equal(parsePlaceText(''), null);
});

test('graus, minutos e segundos', () => {
  const p = parsePlaceText(`23°33'01"S 46°38'00"O`)!;
  assert.ok(Math.abs(p.lat - -23.5503) < 0.001 && Math.abs(p.lon - -46.6333) < 0.001);
  assert.equal(parsePlaceText(`23°33'S 46°38'W`)!.lat < 0, true);
});

test('links do Google Maps, Apple Maps e Waze', () => {
  assert.equal(parsePlaceText('https://www.google.com/maps/place/Av.+Paulista/@-23.5613,-46.6565,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-23.5614!4d-46.6558')?.lat, -23.5614);
  assert.equal(parsePlaceText('https://www.google.com/maps/@-23.5613,-46.6565,17z')?.lon, -46.6565);
  assert.equal(parsePlaceText('https://maps.google.com/?q=-23.56,-46.65')?.lat, -23.56);
  assert.equal(parsePlaceText('https://maps.apple.com/?ll=-23.56,-46.65&q=Casa')?.lon, -46.65);
  assert.equal(parsePlaceText('https://waze.com/ul?ll=-23.56%2C-46.65&navigate=yes')?.lat, -23.56);
  assert.equal(parsePlaceText('https://exemplo.com/pagina'), null);
  assert.equal(parsePlaceText('https://maps.app.goo.gl/abc123'), null); // link curto: precisa abrir pela rede, não suportado
});

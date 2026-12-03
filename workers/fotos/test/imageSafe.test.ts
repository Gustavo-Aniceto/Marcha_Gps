import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeImage, MAX_SIDE_PX } from '../src/imageSafe.ts';

const hex = (s: string) => Uint8Array.from(Buffer.from(s.replace(/\s/g, ''), 'hex'));
const txt = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));
const cat = (...p: Uint8Array[]) => Uint8Array.from(Buffer.concat(p));
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));

function jpeg(w: number, h: number, extra: Uint8Array[] = [], tail: Uint8Array = new Uint8Array()) {
  const sof = hex(`ffc0 000b 08 ${h.toString(16).padStart(4, '0')} ${w.toString(16).padStart(4, '0')} 01 01 11 00`);
  const sos = hex('ffda 0008 01 01 00 00 3f 00');
  return cat(hex('ffd8'), hex('ffe0 0010 4a46494600 0101 00 0001 0001 0000'), ...extra, sof, sos, hex('12 34 ff00 56'), hex('ffd9'), tail);
}
const exif = (gps: string) => cat(hex(`ffe1 ${(gps.length + 8).toString(16).padStart(4, '0')}`), txt('Exif\0\0'), txt(gps));

test('jpeg: tira EXIF/GPS, comentário e o que vem depois do fim', () => {
  const r = sanitizeImage(jpeg(800, 600, [exif('GPS-23.55,-46.63'), hex('fffe 0005 616263')], txt('MZ-programa-escondido')), 'jpg');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.width, 800);
  assert.equal(r.height, 600);
  assert.ok(!has(r.bytes, 'GPS-23'));
  assert.ok(!has(r.bytes, 'Exif'));
  assert.ok(!has(r.bytes, 'programa'));
  assert.ok(has(r.bytes, 'JFIF'));
  assert.equal(r.bytes[r.bytes.length - 2], 0xff);
  assert.equal(r.bytes[r.bytes.length - 1], 0xd9);
});

test('jpeg: sem fim de imagem ou com dados quebrados é recusado', () => {
  assert.equal(sanitizeImage(hex('ffd8ffe0'), 'jpg').ok, false);
  assert.equal(sanitizeImage(txt('MZ quase um jpeg'), 'jpg').ok, false);
  const semFim = jpeg(10, 10).subarray(0, -2);
  assert.equal(sanitizeImage(semFim, 'jpg').ok, false);
});

test('jpeg: imagem com 20 mil pixels de largura é recusada', () => {
  const r = sanitizeImage(jpeg(20000, 100), 'jpg');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.error, 'imagem_enorme');
  assert.equal(sanitizeImage(jpeg(MAX_SIDE_PX, 100), 'jpg').ok, true);
  assert.equal(sanitizeImage(jpeg(6000, 5000), 'jpg').ok, false); // 30 milhões de pixels
});

function png(w: number, h: number, extra: Uint8Array[] = [], tail: Uint8Array = new Uint8Array()) {
  const chunk = (t: string, d: Uint8Array) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(d.length);
    return cat(len, txt(t), d, hex('00000000'));
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return cat(hex('89504e470d0a1a0a'), chunk('IHDR', ihdr), ...extra, chunk('IDAT', hex('789c6300')), chunk('IEND', new Uint8Array()), tail);
}
const pngText = (s: string) => {
  const d = txt('Comment\0' + s);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(d.length);
  return cat(len, txt('tEXt'), d, hex('00000000'));
};

test('png: tira texto/metadados e o que vem depois do IEND', () => {
  const r = sanitizeImage(png(64, 64, [pngText('lat=-23.5')], txt('PK-zip-escondido')), 'png');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(!has(r.bytes, 'lat='));
  assert.ok(!has(r.bytes, 'zip-escondido'));
  assert.ok(has(r.bytes, 'IDAT'));
  assert.equal(r.width, 64);
});

test('png: gigante ou truncado é recusado', () => {
  assert.equal(sanitizeImage(png(20000, 10), 'png').ok, false);
  assert.equal(sanitizeImage(png(10, 10).subarray(0, 40), 'png').ok, false);
});

function webp(chunks: Uint8Array[]) {
  const body = cat(txt('WEBP'), ...chunks);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  return cat(txt('RIFF'), size, body);
}
const wchunk = (t: string, d: Uint8Array) => {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(d.length);
  return cat(txt(t), len, d, d.length & 1 ? hex('00') : new Uint8Array());
};
function vp8x(flags: number, w: number, h: number) {
  const d = Buffer.alloc(10);
  d[0] = flags;
  d.writeUIntLE(w - 1, 4, 3);
  d.writeUIntLE(h - 1, 7, 3);
  return wchunk('VP8X', d);
}
const vp8l = (w: number, h: number) => {
  const d = Buffer.alloc(6);
  d[0] = 0x2f;
  d.writeUInt32LE(((h - 1) << 14) | (w - 1), 1);
  return wchunk('VP8L', d);
};

test('webp: tira EXIF/XMP e limpa as marcas no cabeçalho', () => {
  const r = sanitizeImage(webp([vp8x(0x08 | 0x04, 100, 80), vp8l(100, 80), wchunk('EXIF', txt('GPS-1,2')), wchunk('XMP ', txt('xmp-data'))]), 'webp');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(!has(r.bytes, 'GPS-1'));
  assert.ok(!has(r.bytes, 'xmp-data'));
  assert.equal(r.width, 100);
  assert.equal(r.height, 80);
  const i = Buffer.from(r.bytes).indexOf('VP8X');
  assert.equal(r.bytes[i + 8] & (0x08 | 0x04 | 0x20), 0);
});

test('webp: animado e gigante são recusados', () => {
  const anim = sanitizeImage(webp([vp8x(0x02, 10, 10), wchunk('ANIM', hex('00000000 0000')), vp8l(10, 10)]), 'webp');
  assert.equal(anim.ok, false);
  assert.equal(sanitizeImage(webp([vp8l(16000, 100)]), 'webp').ok, false);
});

test('formato desconhecido é recusado', () => {
  assert.equal(sanitizeImage(hex('47494638'), 'gif').ok, false);
});

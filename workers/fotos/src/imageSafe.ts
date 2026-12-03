// Limpeza das imagens recebidas (sem imports: roda no Worker e nos testes).
// Reescreve o arquivo guardando só o que desenha a imagem:
//  - tira metadados (EXIF/GPS, XMP, comentários, perfis) e qualquer coisa colada depois do fim da imagem
//    (programa disfarçado de JPEG, zip "poliglota");
//  - recusa imagem gigante (largura/altura/pixels), que estoura memória de quem for abrir.

export const MAX_SIDE_PX = 6000;
export const MAX_PIXELS = 24_000_000;

export type SafeResult =
  | { ok: true; bytes: Uint8Array; width: number; height: number }
  | { ok: false; error: 'nao_e_imagem' | 'imagem_enorme' | 'imagem_animada' };

const BAD: SafeResult = { ok: false, error: 'nao_e_imagem' };

function concat(parts: Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function tooBig(w: number, h: number): boolean {
  return w > MAX_SIDE_PX || h > MAX_SIDE_PX || w * h > MAX_PIXELS;
}

function finish(parts: Uint8Array[], w: number, h: number): SafeResult {
  if (!(w > 0) || !(h > 0)) return BAD;
  if (tooBig(w, h)) return { ok: false, error: 'imagem_enorme' };
  return { ok: true, bytes: concat(parts), width: w, height: h };
}

function sanitizeJpeg(b: Uint8Array): SafeResult {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return BAD;
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  let w = 0;
  let h = 0;
  let done = false;
  while (i < b.length) {
    if (b[i] !== 0xff) return BAD;
    while (i < b.length && b[i] === 0xff) i++; // bytes de enchimento
    if (i >= b.length) return BAD;
    const m = b[i++];
    if (m === 0xd9) {
      out.push(Uint8Array.of(0xff, 0xd9));
      done = true;
      break; // o que vier depois do fim da imagem é descartado
    }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      out.push(Uint8Array.of(0xff, m));
      continue;
    }
    if (m === 0x00 || i + 2 > b.length) return BAD;
    const len = (b[i] << 8) | b[i + 1];
    if (len < 2 || i + len > b.length) return BAD;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (len < 8) return BAD;
      h = (b[i + 3] << 8) | b[i + 4];
      w = (b[i + 5] << 8) | b[i + 6];
    }
    // some APP1..APP13 (EXIF, XMP, Photoshop...), APP15 e comentário; fica APP0 (JFIF) e APP14 (Adobe, cor)
    const drop = (m >= 0xe1 && m <= 0xed) || m === 0xef || m === 0xfe;
    if (!drop) {
      out.push(Uint8Array.of(0xff, m));
      out.push(b.subarray(i, i + len));
    }
    i += len;
    if (m === 0xda) {
      const start = i;
      while (i < b.length) {
        if (b[i] === 0xff) {
          const n = b[i + 1];
          if (n === undefined) break;
          if (n === 0x00 || (n >= 0xd0 && n <= 0xd7)) {
            i += 2;
            continue;
          }
          if (n === 0xff) {
            i++;
            continue;
          }
          break;
        }
        i++;
      }
      out.push(b.subarray(start, i));
    }
  }
  if (!done) return BAD;
  return finish(out, w, h);
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS']);

function u32be(b: Uint8Array, i: number): number {
  return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
}

function sanitizePng(b: Uint8Array): SafeResult {
  if (b.length < 33) return BAD;
  for (let k = 0; k < 8; k++) if (b[k] !== PNG_SIG[k]) return BAD;
  const out: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  let w = 0;
  let h = 0;
  let first = true;
  let done = false;
  while (i + 12 <= b.length) {
    const len = u32be(b, i);
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    const total = 12 + len;
    if (len > b.length || i + total > b.length) return BAD;
    if (first) {
      if (type !== 'IHDR' || len < 13) return BAD;
      w = u32be(b, i + 8);
      h = u32be(b, i + 12);
      if (tooBig(w, h)) return { ok: false, error: 'imagem_enorme' };
      first = false;
    }
    if (PNG_KEEP.has(type)) out.push(b.subarray(i, i + total));
    i += total;
    if (type === 'IEND') {
      done = true;
      break; // descarta o que vier depois
    }
  }
  if (!done) return BAD;
  return finish(out, w, h);
}

function ascii(b: Uint8Array, i: number): string {
  return String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
}

function u32le(b: Uint8Array, i: number): number {
  return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
}

function sanitizeWebp(b: Uint8Array): SafeResult {
  if (b.length < 20 || ascii(b, 0) !== 'RIFF' || ascii(b, 8) !== 'WEBP') return BAD;
  const end = Math.min(b.length, 8 + u32le(b, 4));
  const chunks: Uint8Array[] = [];
  let i = 12;
  let w = 0;
  let h = 0;
  let sawImage = false;
  while (i + 8 <= end) {
    const type = ascii(b, i);
    const len = u32le(b, i + 4);
    const padded = len + (len & 1);
    if (i + 8 + len > end) return BAD;
    const data = b.subarray(i + 8, i + 8 + len);
    if (type === 'ANIM' || type === 'ANMF') return { ok: false, error: 'imagem_animada' };
    if (type === 'VP8X') {
      if (len < 10) return BAD;
      if (data[0] & 0x02) return { ok: false, error: 'imagem_animada' };
      w = (data[4] | (data[5] << 8) | (data[6] << 16)) + 1;
      h = (data[7] | (data[8] << 8) | (data[9] << 16)) + 1;
      const fixed = new Uint8Array(data); // limpa as marcas de ICC, EXIF e XMP
      fixed[0] &= ~(0x20 | 0x08 | 0x04);
      chunks.push(b.subarray(i, i + 8), fixed);
      if (len & 1) chunks.push(Uint8Array.of(0));
    } else if (type === 'VP8 ' || type === 'VP8L' || type === 'ALPH') {
      if (type === 'VP8 ') {
        if (len < 10 || data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) return BAD;
        if (!w) {
          w = (data[6] | (data[7] << 8)) & 0x3fff;
          h = (data[8] | (data[9] << 8)) & 0x3fff;
        }
        sawImage = true;
      } else if (type === 'VP8L') {
        if (len < 5 || data[0] !== 0x2f) return BAD;
        if (!w) {
          const bits = u32le(data, 1);
          w = (bits & 0x3fff) + 1;
          h = ((bits >>> 14) & 0x3fff) + 1;
        }
        sawImage = true;
      }
      chunks.push(b.subarray(i, i + 8 + padded > end ? i + 8 + len : i + 8 + padded));
    }
    // EXIF, XMP, ICCP e qualquer outro pedaço: descartado
    i += 8 + padded;
  }
  if (!sawImage) return BAD;
  const body = concat(chunks);
  const head = new Uint8Array(12);
  head.set([0x52, 0x49, 0x46, 0x46], 0);
  const size = 4 + body.length;
  head[4] = size & 0xff;
  head[5] = (size >>> 8) & 0xff;
  head[6] = (size >>> 16) & 0xff;
  head[7] = (size >>> 24) & 0xff;
  head.set([0x57, 0x45, 0x42, 0x50], 8);
  return finish([head, body], w, h);
}

export function sanitizeImage(bytes: Uint8Array, ext: string): SafeResult {
  if (ext === 'jpg') return sanitizeJpeg(bytes);
  if (ext === 'png') return sanitizePng(bytes);
  if (ext === 'webp') return sanitizeWebp(bytes);
  return BAD;
}

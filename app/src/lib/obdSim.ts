// Carro simulado (ELM327 de mentirinha): SÓ para os testes. Nunca mostrar na tela: o app só exibe dado real lido do carro.
import type { Send } from './obd.ts';

export interface SimOptions {
  dtcs?: string[];          // códigos guardados, ex.: ['P0133', 'P0300']
  pending?: string[];
  mil?: boolean;
  alive?: boolean;          // false = carro desligado (não responde)
  vin?: string;
  pids?: Record<number, number[]>;   // PID → bytes de resposta
  notReady?: boolean;       // monitores incompletos
}

const DEFAULT_PIDS: Record<number, number[]> = {
  0x04: [0x4d], 0x05: [0x7b], 0x06: [0x7f], 0x07: [0x84], 0x0b: [0x23], 0x0c: [0x0e, 0xa0], 0x0f: [0x4a], 0x11: [0x1c],
  0x2f: [0x80], 0x42: [0x38, 0x92],
};

const h = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const hexBytes = (b: number[]) => b.map(h).join(' ');

function pairs(codes: string[]): number[] {
  const out: number[] = [];
  for (const c of codes) {
    const sys = 'PCBU'.indexOf(c[0]);
    out.push((sys << 6) | (parseInt(c[1], 10) << 4) | parseInt(c[2], 16), (parseInt(c[3], 16) << 4) | parseInt(c[4], 16));
  }
  return out;
}

export function simCar(o: SimOptions = {}): { send: Send; sent: string[] } {
  const sent: string[] = [];
  const pids = o.pids ?? DEFAULT_PIDS;
  const dtcs = o.dtcs ?? [];
  const mil = o.mil ?? dtcs.length > 0;
  const mask = (base: number) => {
    const m = [0, 0, 0, 0];
    for (let i = 0; i < 32; i++) {
      const pid = base + i + 1;
      const has = pid === 0x01 || pid in pids || (pid === base + 0x20 && Object.keys(pids).some((k) => Number(k) > base + 0x20));
      if (has) m[i >> 3] |= 0x80 >> (i & 7);
    }
    return m;
  };
  const status = [(mil ? 0x80 : 0) | dtcs.length, 0x07 | (o.notReady ? 0x40 : 0), 0xe5, o.notReady ? 0x21 : 0x00];
  const vinBytes = [...(o.vin ?? '9BWZZZ377VT004251')].map((c) => c.charCodeAt(0));
  const vinFrames = ['014', `0: 49 02 01 ${hexBytes(vinBytes.slice(0, 3))}`, `1: ${hexBytes(vinBytes.slice(3, 10))}`, `2: ${hexBytes(vinBytes.slice(10, 17))}`];
  const d = pairs(dtcs);
  const reply = (c: string): string => {
    if (/^AT/.test(c)) return c === 'ATZ' ? 'ELM327 v1.5\r>' : 'OK\r>';
    if (c === '0100') return `SEARCHING...\r41 00 ${hexBytes(mask(0))}\r>`;
    if (c === '0120') return `41 20 ${hexBytes(mask(0x20))}\r>`;
    if (c === '0140') return `41 40 ${hexBytes(mask(0x40))}\r>`;
    if (c === '0160') return 'NO DATA\r>';
    if (c === '0101') return `41 01 ${hexBytes(status)}\r>`;
    if (c === '03') return dtcs.length ? `43 ${h(dtcs.length)} ${hexBytes(d)}\r>` : '43 00\r>';
    if (c === '07') return o.pending?.length ? `47 ${h(o.pending.length)} ${hexBytes(pairs(o.pending))}\r>` : '47 00\r>';
    if (c === '04') return '44\r>';
    if (c === '0902') return `${vinFrames.join('\r')}\r>`;
    if (c === '020200') return dtcs.length ? `42 02 00 ${hexBytes(d.slice(0, 2))}\r>` : 'NO DATA\r>';
    let m = c.match(/^01([0-9A-F]{2})$/);
    if (m && parseInt(m[1], 16) in pids) return `41 ${m[1]} ${hexBytes(pids[parseInt(m[1], 16)])}\r>`;
    m = c.match(/^02([0-9A-F]{2})00$/);
    if (m && parseInt(m[1], 16) in pids) return `42 ${m[1]} 00 ${hexBytes(pids[parseInt(m[1], 16)])}\r>`;
    return 'NO DATA\r>';
  };
  return {
    sent,
    send: async (c) => {
      sent.push(c);
      if (o.alive === false && c === '0100') return 'UNABLE TO CONNECT\r>';
      return reply(c);
    },
  };
}

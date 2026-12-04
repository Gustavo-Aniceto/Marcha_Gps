// Baixa e guarda no aparelho as ruas de mão única em volta (quadradinhos de ~1 km do OpenStreetMap, via Overpass).
// Poucos pedidos: cada quadradinho é baixado uma vez e vale 14 dias; falhou, espera 5 min antes de tentar de novo.
import { onewayHeading, overpassQuery, parseOverpass, tileOf, TILE, type HeadingIn, type OneWay } from './oneway.ts';

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const TTL_MS = 14 * 24 * 3600_000;
const RETRY_MS = 5 * 60_000;
const MAX_STORED = 40;
const MAX_PER_HOUR = 40; // teto de quadradinhos novos por hora (educado com os servidores públicos)
const PREFIX = 'marcha.mu.';

interface Stored { at: number; w: [number, number][][] }

function store(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export class OnewayIndex {
  private tiles = new Map<string, OneWay[]>();
  private busy = new Set<string>();
  private failedAt = new Map<string, number>();
  private started: number[] = [];
  private fetcher: typeof fetch;
  constructor(fetcher: typeof fetch = (...a) => fetch(...a)) { this.fetcher = fetcher; }

  /** garante os dados do quadradinho do ponto (e do vizinho, se estiver colado na borda) */
  ensure(lat: number, lon: number): void {
    const t = tileOf(lat, lon);
    this.want(t.key);
    const fr = (lat + 90) / TILE - t.row, fc = (lon + 180) / TILE - t.col, edge = 0.15; // ~165 m
    const dr = fr < edge ? -1 : fr > 1 - edge ? 1 : 0, dc = fc < edge ? -1 : fc > 1 - edge ? 1 : 0;
    if (dr) this.want(`${t.row + dr}_${t.col}`);
    if (dc) this.want(`${t.row}_${t.col + dc}`);
    if (dr && dc) this.want(`${t.row + dr}_${t.col + dc}`);
  }

  private want(key: string): void {
    if (this.tiles.has(key) || this.busy.has(key)) return;
    const cached = this.readCache(key);
    if (cached) { this.tiles.set(key, cached); return; }
    const failed = this.failedAt.get(key);
    if (failed && Date.now() - failed < RETRY_MS) return;
    const now = Date.now();
    this.started = this.started.filter((t) => now - t < 3600_000);
    if (this.busy.size >= 2 || this.started.length >= MAX_PER_HOUR) return;
    this.started.push(now);
    this.busy.add(key);
    this.download(key).then((ways) => {
      if (ways) { this.tiles.set(key, ways); this.writeCache(key, ways); } else this.failedAt.set(key, Date.now());
    }).finally(() => this.busy.delete(key));
  }

  private async download(key: string): Promise<OneWay[] | null> {
    const q = overpassQuery(key);
    if (!q) return null;
    for (const url of SERVERS) {
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 15_000);
        const res = await this.fetcher(url, {
          method: 'POST', body: new URLSearchParams({ data: q }), signal: ctl.signal,
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        return parseOverpass(await res.json());
      } catch { /* tenta o próximo servidor */ }
    }
    return null;
  }

  private readCache(key: string): OneWay[] | null {
    const s = store();
    if (!s) return null;
    try {
      const raw = s.getItem(PREFIX + key);
      if (!raw) return null;
      const d = JSON.parse(raw) as Stored;
      if (!d || Date.now() - d.at > TTL_MS || !Array.isArray(d.w)) { s.removeItem(PREFIX + key); return null; }
      return d.w.map((pts) => ({ pts }));
    } catch { return null; }
  }

  private writeCache(key: string, ways: OneWay[]): void {
    const s = store();
    if (!s) return;
    try {
      const idx = (JSON.parse(s.getItem(PREFIX + 'idx') ?? '[]') as string[]).filter((k) => k !== key);
      idx.push(key);
      while (idx.length > MAX_STORED) { const old = idx.shift(); if (old) s.removeItem(PREFIX + old); }
      s.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), w: ways.map((w) => w.pts) } satisfies Stored));
      s.setItem(PREFIX + 'idx', JSON.stringify(idx));
    } catch { /* sem espaço: segue só em memória */ }
  }

  /** ruas de mão única já carregadas em volta do ponto */
  private near(lat: number, lon: number): OneWay[] {
    const t = tileOf(lat, lon);
    const out: OneWay[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const w = this.tiles.get(`${t.row + dr}_${t.col + dc}`);
      if (w) out.push(...w);
    }
    return out;
  }

  /** direção certa pro carrinho nesse ponto (pede os dados em segundo plano) */
  fix(p: HeadingIn): number | null {
    this.ensure(p.lat, p.lon);
    return onewayHeading(this.near(p.lat, p.lon), p);
  }
}

export const oneway = new OnewayIndex();

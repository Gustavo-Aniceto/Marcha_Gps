// Ruas de mão única: o carrinho vira pro lado certo da rua mesmo quando o GPS não diz pra onde ele aponta
// (parado, devagar, sinal ruim). Dados do OpenStreetMap em quadradinhos de ~1 km, guardados no aparelho.
// Lógica pura (testada): ler a resposta do Overpass, achar o trecho de mão única mais perto e a direção dele.
import { angleDiff, bearing, distM } from './nav.ts';

export interface OneWay { pts: [number, number][] } // [lat, lon] já na ordem em que se anda (mão única)

export const TILE = 0.01; // ~1,1 km
export const SNAP_M = 18;  // só vale trecho a no máximo isso de distância

export function tileOf(lat: number, lon: number): { row: number; col: number; key: string } {
  const row = Math.floor((lat + 90) / TILE + 1e-9), col = Math.floor((lon + 180) / TILE + 1e-9);
  return { row, col, key: `${row}_${col}` };
}
export function tileBox(key: string): { south: number; west: number; north: number; east: number } | null {
  const m = /^(\d{1,5})_(\d{1,5})$/.exec(key);
  if (!m) return null;
  const south = +(Number(m[1]) * TILE - 90).toFixed(5), west = +(Number(m[2]) * TILE - 180).toFixed(5);
  return { south, west, north: +(south + TILE).toFixed(5), east: +(west + TILE).toFixed(5) };
}

/** Consulta Overpass: vias de mão única (tag oneway, rotatória, autopista) dentro do quadradinho. */
export function overpassQuery(key: string): string | null {
  const b = tileBox(key);
  if (!b) return null;
  const bb = `${b.south},${b.west},${b.north},${b.east}`;
  return `[out:json][timeout:20];(`
    + `way["highway"]["oneway"~"^(yes|true|1|-1)$"](${bb});`
    + `way["highway"]["junction"="roundabout"](${bb});`
    + `way["highway"~"^(motorway|motorway_link)$"]["oneway"!="no"](${bb});`
    + `);out geom tags;`;
}

interface RawEl { type?: string; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[] }

/** Lê a resposta do Overpass e devolve só o que precisa: pontos na ordem de rodar (inverte quando oneway=-1). */
export function parseOverpass(body: unknown): OneWay[] {
  const els = (body as { elements?: RawEl[] } | null)?.elements;
  if (!Array.isArray(els)) return [];
  const out: OneWay[] = [];
  for (const e of els) {
    if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
    const tag = e.tags?.oneway;
    if (tag === 'no') continue;
    const reverse = tag === '-1';
    const pts = e.geometry.map((g) => [Math.round(g.lat * 1e5) / 1e5, Math.round(g.lon * 1e5) / 1e5] as [number, number]);
    out.push({ pts: reverse ? pts.reverse() : pts });
  }
  return out;
}

interface Near { dist: number; heading: number }

/** Trecho de mão única mais perto do ponto (até `within` metros) e a direção em que se anda nele. */
export function nearestSegments(ways: OneWay[], lat: number, lon: number, within = SNAP_M): Near[] {
  const kx = Math.cos((lat * Math.PI) / 180) * 111320, ky = 110540;
  const found: Near[] = [];
  for (const w of ways) {
    for (let i = 0; i + 1 < w.pts.length; i++) {
      const [aLat, aLon] = w.pts[i], [bLat, bLon] = w.pts[i + 1];
      const ax = (aLon - lon) * kx, ay = (aLat - lat) * ky, bx = (bLon - lon) * kx, by = (bLat - lat) * ky;
      const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      if (len2 < 1) continue;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d <= within) found.push({ dist: d, heading: bearing({ lat: aLat, lon: aLon }, { lat: bLat, lon: bLon }) });
    }
  }
  return found.sort((a, b) => a.dist - b.dist);
}

export interface HeadingIn { lat: number; lon: number; heading: number | null; speed?: number | null }

/**
 * Direção certa pro carrinho:
 * - sem trecho de mão única por perto: fica como veio do GPS;
 * - andando rápido com direção boa do GPS: só "alisa" se a rua for mais ou menos na mesma linha (±35°);
 * - parado/devagar, sem direção, de lado ou de ré em relação à rua: vira pro sentido da rua.
 * Vários trechos juntos (cruzamento): vale o que combina com a direção do GPS; sem GPS, o mais perto.
 */
export function onewayHeading(ways: OneWay[], p: HeadingIn): number | null {
  if (!ways.length) return p.heading;
  const near = nearestSegments(ways, p.lat, p.lon);
  if (!near.length) return p.heading;
  const gps = p.heading != null && Number.isFinite(p.heading) ? p.heading : null;
  const fast = (p.speed ?? 0) >= 4 && gps != null; // ~15 km/h
  const closest = near[0].dist;
  const pool = near.filter((n) => n.dist <= closest + 4); // empate (GPS não separa ruas coladas)
  let pick = pool[0];
  if (gps != null) pick = pool.reduce((best, n) => (angleDiff(n.heading, gps) < angleDiff(best.heading, gps) ? n : best), pool[0]);
  if (gps != null && p.speed == null) {
    // velocidade desconhecida (carro dos outros): só vira se a rua estiver na mesma linha do GPS; atravessando fica como está
    const d = angleDiff(pick.heading, gps);
    return d <= 60 || d >= 120 ? pick.heading : gps;
  }
  if (fast) {
    // rápido e direção boa: confia no GPS, a não ser que a rua seja quase a mesma linha (tira só o tremido)
    return angleDiff(pick.heading, gps!) <= 35 ? pick.heading : gps;
  }
  return pick.heading;
}

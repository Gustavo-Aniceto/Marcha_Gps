// Desenho isométrico (3D "de brinquedo") dos pinos de Casa e Trabalho no mapa. Puro: só gera pontos e cores (testado).
export type Pt = [number, number];
const COS = Math.cos(Math.PI / 6), SIN = 0.5;

/** Projeta (x,y,z) em unidades no quadro 2D: x vai pra direita-baixo, y pra esquerda-baixo, z sobe. */
export function iso(origin: Pt, u: number, x: number, y: number, z: number): Pt {
  return [origin[0] + (x - y) * COS * u, origin[1] + (x + y) * SIN * u - z * u];
}

export const pts = (p: Pt[]) => p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');

/** Escurece (f<1) ou clareia (f>1) uma cor #RRGGBB. */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1))));
  const r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

export interface Face { points: string; fill: string }

/** Caixa x0..x1 × y0..y1 × z0..z1: topo, frente-esquerda (y alto) e frente-direita (x alto), com luz vinda de cima/esquerda. */
export function isoBox(origin: Pt, u: number, b: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }, color: string): { top: Face; left: Face; right: Face } {
  const P = (x: number, y: number, z: number) => iso(origin, u, x, y, z);
  return {
    top: { points: pts([P(b.x0, b.y0, b.z1), P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x0, b.y1, b.z1)]), fill: shade(color, 1.25) },
    left: { points: pts([P(b.x0, b.y1, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x0, b.y1, b.z0)]), fill: shade(color, 0.82) },
    right: { points: pts([P(b.x1, b.y1, b.z1), P(b.x1, b.y0, b.z1), P(b.x1, b.y0, b.z0), P(b.x1, b.y1, b.z0)]), fill: shade(color, 0.6) },
  };
}

/** Casa: corpo (caixa) + telhado de duas águas (cumeeira no eixo x) + porta na face direita. */
export function houseShape(origin: Pt, u: number, color: string, roof: string, door: string) {
  const body = isoBox(origin, u, { x0: 0, x1: 1.6, y0: 0, y1: 1.2, z0: 0, z1: 0.9 }, color);
  const P = (x: number, y: number, z: number) => iso(origin, u, x, y, z);
  const ridge = 1.55;
  return {
    body,
    roofLeft: { points: pts([P(-0.1, 1.3, 0.85), P(1.7, 1.3, 0.85), P(1.7, 0.6, ridge), P(-0.1, 0.6, ridge)]), fill: shade(roof, 0.85) },
    roofGableR: { points: pts([P(1.7, 1.3, 0.85), P(1.7, -0.1, 0.85), P(1.7, 0.6, ridge)]), fill: shade(roof, 0.6) },
    door: { points: pts([P(1.6, 0.35, 0), P(1.6, 0.75, 0), P(1.6, 0.75, 0.55), P(1.6, 0.35, 0.55)]), fill: door },
  };
}

/** Maleta: caixa baixa e larga, alça em arco no topo e trava na frente. */
export function caseShape(origin: Pt, u: number, color: string, accent: string) {
  const body = isoBox(origin, u, { x0: 0, x1: 1.7, y0: 0, y1: 0.8, z0: 0, z1: 1.0 }, color);
  const P = (x: number, y: number, z: number) => iso(origin, u, x, y, z);
  const handle = `M ${P(0.6, 0.4, 1.0).join(' ')} L ${P(0.6, 0.4, 1.3).join(' ')} L ${P(1.1, 0.4, 1.3).join(' ')} L ${P(1.1, 0.4, 1.0).join(' ')}`;
  const lock = { points: pts([P(0.75, 0.8, 0.62), P(0.95, 0.8, 0.62), P(0.95, 0.8, 0.42), P(0.75, 0.8, 0.42)]), fill: accent };
  const band = { points: pts([P(0, 0.8, 0.55), P(1.7, 0.8, 0.55), P(1.7, 0.8, 0.5), P(0, 0.8, 0.5)]), fill: shade(color, 0.55) };
  return { body, handle, lock, band };
}

// O mecânico da oficina: um boneco que anda pelo tabuleiro e "mexe" no carro e nas peças colocadas.
// Puro (sem React): escolhe a próxima peça, acha o caminho pelas casas livres (BFS), anda e faz a ação.
// Não grava nada em lugar nenhum: é só enfeite que se refaz sozinho quando as peças mudam.
import { BOARD, cellsOf, type GarageItem, type ItemKind } from './garageBoard.ts';

export type Cell = [number, number];
export type Action = 'polir' | 'ferramenta' | 'pneu' | 'peca' | 'prateleira' | 'beber' | 'olhar' | 'regar';

/** O que o mecânico faz em cada tipo de peça. */
export const ACTION_OF: Record<ItemKind, Action> = {
  car: 'polir', lift: 'olhar', toolbox: 'ferramenta', tires: 'pneu', parts: 'peca',
  shelf: 'prateleira', fridge: 'beber', neon: 'olhar', plant: 'regar', flag: 'olhar',
};

/** Quanto mais alto, mais vezes ele vai lá. O carro é a estrela. */
const WEIGHT: Record<ItemKind, number> = {
  car: 4, lift: 1, toolbox: 2, tires: 2, parts: 2, shelf: 2, fridge: 1, neon: 1, plant: 1, flag: 1,
};

export const WALK_SPEED = 1.7; // casas por segundo

export interface Worker {
  /** posição em casas (centro do boneco; 4.5 = meio da casa 4) */
  x: number; y: number;
  /** casas que faltam andar (a próxima é a primeira) */
  path: Cell[];
  /** pra onde está olhando (vetor de eixo: [1,0] [-1,0] [0,1] [0,-1]) */
  face: Cell;
  action: Action | null;
  actionLeft: number;
  /** relógio da animação, em segundos */
  t: number;
  lastTarget: string | null;
}

export type Rng = () => number;

const key = (x: number, y: number) => `${x},${y}`;
const DIRS: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Casas onde o boneco não pisa: tudo que as peças ocupam. */
export function blockedCells(items: GarageItem[]): Set<string> {
  const s = new Set<string>();
  for (const it of items) for (const [x, y] of cellsOf(it)) s.add(key(x, y));
  return s;
}

const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < BOARD && y < BOARD;

/** Caminho mais curto por casas livres (sem a casa de partida). `null` se não chega. */
export function findPath(blocked: Set<string>, from: Cell, goal: Cell): Cell[] | null {
  if (from[0] === goal[0] && from[1] === goal[1]) return [];
  const prev = new Map<string, string>();
  const seen = new Set<string>([key(from[0], from[1])]);
  const q: Cell[] = [from];
  for (let i = 0; i < q.length; i++) {
    const [cx, cy] = q[i];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy, k = key(nx, ny);
      if (!inside(nx, ny) || seen.has(k) || blocked.has(k)) continue;
      seen.add(k); prev.set(k, key(cx, cy));
      if (nx === goal[0] && ny === goal[1]) {
        const out: Cell[] = [[nx, ny]];
        let cur = key(cx, cy);
        while (cur !== key(from[0], from[1])) {
          const [px, py] = cur.split(',').map(Number);
          out.unshift([px, py]); cur = prev.get(cur) as string;
        }
        return out;
      }
      q.push([nx, ny]);
    }
  }
  return null;
}

/** Onde o boneco nasce: a casa livre mais perto da frente do tabuleiro. */
export function newWorker(items: GarageItem[]): Worker | null {
  const blocked = blockedCells(items);
  let best: Cell | null = null;
  for (let y = BOARD - 1; y >= 0 && !best; y--) for (let x = Math.floor(BOARD / 2); x < BOARD && !best; x++) {
    if (!blocked.has(key(x, y))) best = [x, y];
  }
  if (!best) return null;
  return { x: best[0] + 0.5, y: best[1] + 0.5, path: [], face: [-1, 0], action: null, actionLeft: 1, t: 0, lastTarget: null };
}

/** Escolhe a próxima peça, o caminho até ela e começa a andar. Sem lugar pra ficar do lado: espera um pouco. */
export function pickTask(w: Worker, items: GarageItem[], rnd: Rng): Worker {
  const blocked = blockedCells(items);
  const from: Cell = [Math.floor(w.x), Math.floor(w.y)];
  let pool = items.filter((i) => i.id !== w.lastTarget);
  if (pool.length === 0) pool = items;
  const tries = [...pool];
  while (tries.length) {
    const total = tries.reduce((a, i) => a + WEIGHT[i.kind], 0);
    let r = rnd() * total, idx = 0;
    for (; idx < tries.length - 1; idx++) { r -= WEIGHT[tries[idx].kind]; if (r < 0) break; }
    const target = tries.splice(idx, 1)[0];
    let best: { path: Cell[]; face: Cell } | null = null;
    for (const [cx, cy] of cellsOf(target)) for (const [dx, dy] of DIRS) {
      const sx = cx + dx, sy = cy + dy;
      if (!inside(sx, sy) || blocked.has(key(sx, sy))) continue;
      const p = findPath(blocked, from, [sx, sy]);
      if (p && (!best || p.length < best.path.length)) best = { path: p, face: [-dx, -dy] };
    }
    if (best) {
      return { ...w, path: best.path, face: best.path.length ? w.face : best.face, action: null, actionLeft: 0,
               lastTarget: target.id, ...(best.path.length === 0 ? { action: ACTION_OF[target.kind], actionLeft: 3 + rnd() * 2 } : {}),
               // lembra a direção final: ao chegar, ele vira pra peça
               pendingFace: best.face, pendingAction: ACTION_OF[target.kind] } as Worker;
    }
  }
  return { ...w, path: [], action: null, actionLeft: 1.5 };
}

type Planned = Worker & { pendingFace?: Cell; pendingAction?: Action };

/** Anda `dt` segundos. Devolve um boneco novo; refaz a escolha quando acaba a ação. */
export function advance(w0: Worker, dt: number, items: GarageItem[], rnd: Rng): Worker {
  let w = { ...w0, t: w0.t + dt } as Planned;
  let left = Math.min(dt, 0.25);
  for (let guard = 0; guard < 8 && left > 0; guard++) {
    if (w.path.length > 0) {
      const [tx, ty] = w.path[0];
      const gx = tx + 0.5, gy = ty + 0.5;
      const dx = gx - w.x, dy = gy - w.y, dist = Math.hypot(dx, dy);
      const step = WALK_SPEED * left;
      if (dist > 1e-6) w.face = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      if (step >= dist) {
        left -= dist / WALK_SPEED; w.x = gx; w.y = gy; w.path = w.path.slice(1);
        if (w.path.length === 0 && w.pendingAction) {
          w.action = w.pendingAction; w.actionLeft = 3 + rnd() * 2;
          if (w.pendingFace) w.face = w.pendingFace;
          w.pendingAction = undefined;
        }
      } else { w.x += (dx / dist) * step; w.y += (dy / dist) * step; left = 0; }
    } else if (w.actionLeft > 0) {
      const use = Math.min(left, w.actionLeft);
      w.actionLeft -= use; left -= use;
      if (w.actionLeft <= 0) { w.action = null; }
    } else {
      w = pickTask(w, items, rnd) as Planned;
      if (w.path.length === 0 && w.actionLeft <= 0) break;
    }
  }
  return w;
}

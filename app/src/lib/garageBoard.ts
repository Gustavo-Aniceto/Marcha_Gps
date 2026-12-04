// A oficina: tabuleiro 10x10 visto em isométrico, onde a pessoa monta a garagem e deixa o carro dentro.
// Puro (sem React): regras de encaixe (iguais às de `save_garage()` no banco), projeção isométrica e a
// matriz que "deita" o desenho do carrinho visto de cima em cima das casas do tabuleiro.

export const BOARD = 10;
export const MAX_ITEMS = 40;

export type ItemKind = 'car' | 'lift' | 'toolbox' | 'tires' | 'parts' | 'shelf' | 'neon' | 'plant' | 'fridge' | 'flag';
export type Floor = 'grafite' | 'concreto' | 'xadrez' | 'verde';

export interface GarageItem {
  /** só pra o app achar o item na tela; o banco gera o dele */
  id: string;
  kind: ItemKind;
  x: number;
  y: number;
  /** 0 = comprido ao longo do x, 1 = ao longo do y */
  rot: 0 | 1;
  car_id?: string | null;
}

export interface KindInfo { id: ItemKind; label: string; hint: string; long: boolean }

/** Peças da paleta (o carro entra pela lista de carros da pessoa, não por aqui). */
export const KINDS: KindInfo[] = [
  { id: 'lift', label: 'Elevador', hint: '2x2 casas · o carro sobe nele', long: true },
  { id: 'toolbox', label: 'Ferramentas', hint: 'Bancada de ferramentas', long: false },
  { id: 'tires', label: 'Pneus', hint: 'Pilha de pneus', long: false },
  { id: 'parts', label: 'Peças', hint: 'Caixa de peças', long: false },
  { id: 'shelf', label: 'Estante', hint: 'Estante de troféus e peças', long: false },
  { id: 'fridge', label: 'Geladeira', hint: 'A cerveja do pós-rolê', long: false },
  { id: 'neon', label: 'Letreiro', hint: 'Letreiro neon', long: false },
  { id: 'flag', label: 'Bandeira', hint: 'Bandeira da equipe', long: false },
  { id: 'plant', label: 'Planta', hint: 'Um verde pra garagem', long: false },
];

export const FLOORS: { id: Floor; label: string; a: string; b: string }[] = [
  { id: 'grafite', label: 'Grafite', a: '#2A2F38', b: '#242830' },
  { id: 'concreto', label: 'Concreto', a: '#767C86', b: '#6B717B' },
  { id: 'xadrez', label: 'Xadrez', a: '#E4E6EA', b: '#20242B' },
  { id: 'verde', label: 'Epóxi verde', a: '#2D5A3F', b: '#264C36' },
];

/** Carro e elevador ocupam 2x2 casas; o resto, 1. */
export const isLong = (k: ItemKind) => k === 'car' || k === 'lift';
export const kindLabel = (k: ItemKind) => (k === 'car' ? 'Carro' : KINDS.find((i) => i.id === k)?.label ?? k);

/** Casas que o item ocupa. */
export function cellsOf(it: Pick<GarageItem, 'kind' | 'x' | 'y' | 'rot'>): [number, number][] {
  if (!isLong(it.kind)) return [[it.x, it.y]];
  return [[it.x, it.y], [it.x + 1, it.y], [it.x, it.y + 1], [it.x + 1, it.y + 1]];
}

export const inBoard = (cells: [number, number][]) => cells.every(([x, y]) => x >= 0 && y >= 0 && x < BOARD && y < BOARD);

/** Só o carro pode ficar em cima do elevador (e o elevador em baixo do carro). */
export function overlaps(a: GarageItem, b: GarageItem): boolean {
  if (a.id === b.id) return false;
  if ((a.kind === 'car' && b.kind === 'lift') || (a.kind === 'lift' && b.kind === 'car')) return false;
  const bc = new Set(cellsOf(b).map(([x, y]) => `${x},${y}`));
  return cellsOf(a).some(([x, y]) => bc.has(`${x},${y}`));
}

export type PlaceError = 'fora' | 'ocupado' | 'cheio' | null;

/** Dá pra deixar `it` aí? (ignora o próprio item, então serve pra mover e girar). */
export function placeError(items: GarageItem[], it: GarageItem): PlaceError {
  if (!inBoard(cellsOf(it))) return 'fora';
  const others = items.filter((o) => o.id !== it.id);
  if (others.length >= MAX_ITEMS) return 'cheio';
  if (others.some((o) => overlaps(it, o))) return 'ocupado';
  return null;
}

export const PLACE_TEXT: Record<Exclude<PlaceError, null>, string> = {
  fora: 'Não cabe aí: passa da borda do tabuleiro. Escolha outra casa ou gire a peça.',
  ocupado: 'Essa casa já está ocupada. Escolha outra.',
  cheio: 'A garagem está cheia (40 peças). Tire uma pra colocar outra.',
};

/** Item de cima da casa (x,y): o que aparece na frente quando tem carro em cima do elevador. */
export function itemAt(items: GarageItem[], x: number, y: number): GarageItem | null {
  const hit = items.filter((i) => cellsOf(i).some(([cx, cy]) => cx === x && cy === y));
  return hit.find((i) => i.kind === 'car') ?? hit[0] ?? null;
}

/** Gira o item (carro: pra onde a frente aponta; elevador: o sentido dos trilhos). A área é 2x2, então sempre cabe. */
export function rotated(items: GarageItem[], it: GarageItem): GarageItem | null {
  if (!isLong(it.kind)) return it;
  const next = { ...it, rot: (it.rot === 0 ? 1 : 0) as 0 | 1 };
  return placeError(items, next) === null ? next : null;
}

/** Anda a peça `dx`/`dy` casas (setas da oficina). Devolve a peça no lugar novo ou o motivo de não dar. */
export function movedBy(items: GarageItem[], it: GarageItem, dx: number, dy: number): { item: GarageItem } | { error: Exclude<PlaceError, null> } {
  const next = { ...it, x: it.x + dx, y: it.y + dy };
  const err = placeError(items, next);
  return err ? { error: err } : { item: next };
}

/** Onde colocar um carro (ou peça) pela primeira vez: primeira posição livre, do meio pra fora. */
export function firstFree(items: GarageItem[], kind: ItemKind): { x: number; y: number; rot: 0 | 1 } | null {
  const order: [number, number][] = [];
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) order.push([x, y]);
  const c = (BOARD - 1) / 2;
  order.sort((p, q) => Math.hypot(p[0] - c, p[1] - c) - Math.hypot(q[0] - c, q[1] - c));
  for (const rot of (isLong(kind) ? [0, 1] : [0]) as (0 | 1)[]) {
    for (const [x, y] of order) {
      if (placeError(items, { id: '_', kind, x, y, rot }) === null) return { x, y, rot };
    }
  }
  return null;
}

let seq = 0;
export const newItemId = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

/** O que vai pro banco (`save_garage`). */
export function toPayload(items: GarageItem[]) {
  return items.map((i) => ({ kind: i.kind, x: i.x, y: i.y, rot: i.rot, ...(i.car_id ? { car_id: i.car_id } : {}) }));
}

// ---------------------------------------------------------------------------
// Projeção isométrica
// ---------------------------------------------------------------------------
export interface Geom { hw: number; hh: number; ox: number; oy: number }

/** Largura/altura de cada casa (metade) e onde fica o canto de cima do tabuleiro. */
export const GEOM: Geom = { hw: 30, hh: 15, ox: BOARD * 30, oy: 78 };
export const VIEW = { w: BOARD * 2 * GEOM.hw, h: BOARD * 2 * GEOM.hh + GEOM.oy + 18 };

/** Ponto do tabuleiro (em casas, pode ser fracionado) → tela. `z` sobe o ponto em pixels. */
export function project(bx: number, by: number, z = 0, g: Geom = GEOM): { x: number; y: number } {
  return { x: g.ox + (bx - by) * g.hw, y: g.oy + (bx + by) * g.hh - z };
}

/** Tamanho do carro: casas por unidade do desenho (-32..32). Hatch ~1,7 casa; a maior picape (42 unidades) passa um pouco das 2 casas. */
export const CAR_SCALE = 1 / 18;

/**
 * Matriz SVG (a,b,c,d,e,f) que leva o desenho do carrinho (vista de cima, frente pra cima, -32..32)
 * pro meio da área 2x2 que ele ocupa. Rot 0: frente aponta pro +x do tabuleiro; rot 1: pro +y.
 * Como a vista de cima deitada no chão em isométrico é uma transformação afim, não precisa de 3D.
 */
export function carMatrix(it: Pick<GarageItem, 'x' | 'y' | 'rot'>, z = 0, g: Geom = GEOM): [number, number, number, number, number, number] {
  const { hw, hh } = g;
  const k = CAR_SCALE;
  const e = g.ox + hw * (it.x - it.y);
  const f = g.oy + hh * (it.x + it.y + 2) - z;
  if (it.rot === 0) return [-k * hw, k * hh, -k * hw, -k * hh, e, f];
  return [-k * hw, -k * hh, k * hw, -k * hh, e, f];
}

/** Carro 3D de verdade na oficina (só navegador): quantos metros cabem numa casa do tabuleiro. Hatch (3,9 m) ~1,7 casa. */
export const METERS_PER_CELL = 2.3;
/** Pixels do desenho (viewBox) por metro: cada casa tem `hw` de meia largura e a vista é isométrica (45°). */
export const PX_PER_METER = (GEOM.hw / Math.SQRT1_2) / METERS_PER_CELL;
/** Elevação da câmera que bate com `project` (cada casa tem hh = hw / 2): seno = 0,5 -> 30°. */
export const ISO_ELEV_DEG = 30;
/** Direção do carro na tela (graus, horário, 0 = pra cima) quando a frente aponta pro +x / +y do tabuleiro. */
export const ISO_REL: Record<0 | 1, number> = { 0: 135, 1: 225 };

/** Ordem de desenho: de trás pra frente (quem tem x+y menor primeiro). */
export function drawOrder(items: GarageItem[]): GarageItem[] {
  const depth = (i: GarageItem) => Math.max(...cellsOf(i).map(([x, y]) => x + y)) * 10 + (i.kind === 'lift' ? 0 : i.kind === 'car' ? 2 : 1);
  return [...items].sort((a, b) => depth(a) - depth(b));
}

/** Casa (x,y) → polígono do losango na tela. */
export function tilePoints(x: number, y: number, g: Geom = GEOM): string {
  return [project(x, y, 0, g), project(x + 1, y, 0, g), project(x + 1, y + 1, 0, g), project(x, y + 1, 0, g)]
    .map((p) => `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`).join(' ');
}

/** Oficina de partida: o carro no elevador, estantes, ferramentas, pneus e o resto, com corredor livre pro mecânico. */
/** Onde cada carro fica na oficina montada (canto de cima de cada 2x2), conforme quantos carros a pessoa tem. */
export const STARTER_SLOTS: Record<number, [number, number][]> = {
  1: [[4, 4]],
  2: [[2, 4], [6, 4]],
  3: [[2, 2], [6, 2], [4, 5]],
  4: [[2, 2], [6, 2], [2, 5], [6, 5]],
  5: [[2, 2], [6, 2], [2, 5], [6, 5], [4, 4]],
};

/** Oficina inicial. O primeiro carro da lista (o ativo) fica no elevador; os outros ficam no chão, lado a lado. */
export function starterItems(carIds: string | string[]): GarageItem[] {
  const ids = (Array.isArray(carIds) ? carIds : [carIds]).slice(0, 5);
  const mk = (kind: ItemKind, x: number, y: number, rot: 0 | 1 = 0, car_id: string | null = null): GarageItem =>
    ({ id: newItemId(), kind, x, y, rot, car_id });
  const out: GarageItem[] = [mk('plant', 0, 0), mk('plant', 9, 0), mk('neon', 4, 0), mk('neon', 5, 0)];
  for (const x of [1, 2, 3, 6, 7, 8]) out.push(mk('shelf', x, 0));
  for (const y of [1, 2, 3, 4]) out.push(mk('toolbox', 0, y));
  out.push(mk('fridge', 0, 6), mk('parts', 0, 7), mk('plant', 0, 9));
  for (const y of [1, 2, 3, 4]) out.push(mk('tires', 9, y));
  out.push(mk('flag', 9, 6), mk('parts', 9, 7), mk('flag', 3, 9), mk('flag', 6, 9), mk('parts', 5, 9));
  const slots = STARTER_SLOTS[Math.max(1, ids.length)] ?? STARTER_SLOTS[1];
  ids.forEach((id, i) => {
    const [x, y] = slots[i];
    if (i === 0) out.push(mk('lift', x, y, 0));
    out.push(mk('car', x, y, 0, id));
  });
  return out;
}

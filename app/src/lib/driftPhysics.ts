// Drift virtual: arena redonda vista de cima, 60 s. Puro (a tela chama `step` a cada quadro).
// Pontua pelo ÂNGULO de derrapagem, pela duração e por encadear sem bater. A potência (cv) do carro da pessoa dá mais
// força e velocidade final (mais cavalos, mais fácil manter o carro de lado). Nada vem do GPS (regra: nada que premie
// velocidade na rua).
import { HP_MAX, HP_REF, clampHp } from './dragRace.ts';

const HP_MAX_DRIFT = HP_MAX; // 1000 cv: teto do jogo, é a velocidade "agradável" de referência

export const ARENA_R = 40;      // m
export const CONE_R = 5;        // m (círculo no meio, pra contornar)
export const RUN_SECONDS = 60;

/** Desenhos de pista (obstáculos dentro da arena redonda). O ranking é separado por desenho. */
export interface DriftCone { x: number; y: number; r: number }
export interface DriftLayout { id: string; name: string; sub: string; cones: DriftCone[] }
export const DRIFT_LAYOUTS: DriftLayout[] = [
  { id: 'padrao', name: 'Arena', sub: 'Um cone no meio', cones: [{ x: 0, y: 0, r: CONE_R }] },
  { id: 'oito', name: 'Oito', sub: 'Dois cones: faça o 8', cones: [{ x: -16, y: 0, r: 4.5 }, { x: 16, y: 0, r: 4.5 }] },
  { id: 'slalom', name: 'Slalom', sub: 'Quatro cones em fila', cones: [-24, -8, 8, 24].map((x) => ({ x, y: 0, r: 3.5 })) },
  { id: 'rosca', name: 'Rosca', sub: 'Ilha grande no centro', cones: [{ x: 0, y: 0, r: 15 }] },
  { id: 'trevo', name: 'Trevo', sub: 'Cones nos 4 cantos', cones: [[-17, -17], [17, -17], [-17, 17], [17, 17]].map(([x, y]) => ({ x, y, r: 4 })) },
];
export const driftLayoutById = (id: string | null | undefined): DriftLayout => DRIFT_LAYOUTS.find((l) => l.id === id) ?? DRIFT_LAYOUTS[0];
export const DRIFT_MAX_POINTS = 200000; // acima disso o banco recusa
const MIN_SLIP = 0.22;          // rad (~12,6°) pra contar como drift
const MAX_SLIP = 1.4;           // rad: passou disso é rodopio, não drift
const BANK_DELAY = 0.35;        // s sem derrapar pra "guardar" os pontos

export interface DriftInput { steer: -1 | 0 | 1; handbrake: boolean }
export interface DriftState {
  t: number; x: number; y: number; h: number; vx: number; vy: number;
  score: number;      // pontos já guardados
  pending: number;    // pontos da sequência atual (perde se bater)
  driftT: number;     // s da sequência atual
  idle: number;       // s sem derrapar
  mult: number;       // 1..5
  slip: number;       // rad agora
  drifting: boolean;
  hits: number;       // batidas
  hitFlash: number;   // s pra piscar na tela
  bestChain: number;  // maior sequência guardada
  done: boolean;
  hp: number;         // potência usada no jogo (cv)
  cones: DriftCone[]; // obstáculos do desenho de pista escolhido
  near: boolean;      // raspando a parede em drift (ganha pontos extras)
  bonus: number;      // pontos extras da parede na sequência atual (já somados em `pending`)
  slide: number;      // 0..1: o quanto o carro está "solto" (pneu escorregando); sobe com freio de mão ou esterço forte em velocidade
}

export const newDrift = (hp: number = HP_REF, layout: DriftLayout = DRIFT_LAYOUTS[0]): DriftState => ({ cones: layout.cones,
  t: 0, x: 0, y: ARENA_R - 9, h: 0, vx: 9, vy: 0, score: 0, pending: 0, driftT: 0, idle: 0, mult: 1, slip: 0,
  drifting: false, hits: 0, hitFlash: 0, bestChain: 0, done: false, hp: clampHp(hp), slide: 0, near: false, bonus: 0,
});

export const totalScore = (s: DriftState) => Math.min(DRIFT_MAX_POINTS, Math.round(s.score + s.pending));

/** Distância (m) da lateral do carro até a parede em que começa o bônus de passar perto. */
export const WALL_BONUS_GAP = 3;

function bank(s: DriftState): DriftState {
  const chain = s.pending;
  return { ...s, score: s.score + chain, pending: 0, bonus: 0, driftT: 0, mult: 1, bestChain: Math.max(s.bestChain, chain) };
}

export function step(s0: DriftState, input: DriftInput, dt: number): DriftState {
  if (s0.done) return s0;
  let s = { ...s0 };
  const fx = Math.cos(s.h), fy = Math.sin(s.h);
  const lx = -fy, ly = fx;
  let vf = s.vx * fx + s.vy * fy;
  let vl = s.vx * lx + s.vy * ly;
  const speed = Math.hypot(s.vx, s.vy);

  // gás sozinho; mais cv = mais força e velocidade final, em toda a faixa (40 a 1000 cv; 1000 cv é o teto do jogo).
  // Mesmo o carro fraco chega numa velocidade que dá pra derrapar. O freio de mão tira um pouco da força.
  const pw = Math.min(1, Math.max(0.04, s.hp / HP_MAX_DRIFT));
  const vMax = 15 + 13 * Math.pow(pw, 0.6);
  const force = 5 + 25 * Math.pow(pw, 0.6);
  if (vf < vMax) vf += (input.handbrake ? 0.55 : 1) * force * dt;
  vf *= Math.exp(-(0.1 + 0.1 * s.slide) * dt);

  // "solto": freio de mão solta o carro de uma vez; esterço forte em velocidade solta aos poucos; sem nada, ele volta a agarrar
  const hard = input.steer !== 0 && speed > 9;
  let slide = s.slide;
  if (input.handbrake) slide = Math.min(1, slide + 5 * dt);
  else if (hard) slide = Math.min(0.85, slide + 1.5 * dt);
  else slide = Math.max(0, slide - (input.steer === 0 ? 1.6 : 0.5) * dt);
  s.slide = slide;

  // esterço: gira mais com velocidade e ainda mais com o carro solto (traseira escorrega). Quanto mais rápido, mais aberta
  // a curva (limite de força lateral), então segurar o botão faz uma volta redonda em vez de rodopiar. Segurando o botão
  // a curva continua pelo tempo que a pessoa quiser; só passa de ~55° de ângulo o carro segura um pouco o giro pra não
  // virar peão (contra-esterçar sempre funciona por inteiro).
  const slip0 = vf > 0.5 ? Math.atan2(Math.abs(vl), vf) : 0;
  const intoSpin = input.steer !== 0 && Math.sign(vl) === -input.steer;
  const calm = intoSpin ? 1 - 0.5 * Math.min(1, Math.max(0, (slip0 - 0.95) / 0.4)) : 1;
  const wantYaw = (2.2 + 0.9 * slide) * Math.max(0.45, Math.min(1, speed / 8));
  const maxYaw = (30 + 14 * slide) / Math.max(speed, 6);
  const yaw = input.steer * Math.min(wantYaw, maxYaw) * calm;
  s.h += yaw * dt;

  // aderência lateral: agarrado = 7 (o carro segue a frente); solto = 1,1 (o carro desliza de lado por quase 1 s)
  const grip = 7 - 5.9 * slide;
  // recompõe componentes na nova direção (a velocidade no mundo não muda quando só gira)
  const nfx = Math.cos(s.h), nfy = Math.sin(s.h), nlx = -nfy, nly = nfx;
  const wvx = vf * fx + vl * lx, wvy = vf * fy + vl * ly;
  const sp0 = Math.hypot(wvx, wvy);
  let nvf = wvx * nfx + wvy * nfy;
  let nvl = (wvx * nlx + wvy * nly) * Math.exp(-grip * dt);
  // o pneu redireciona a velocidade em vez de só matá-la: devolve 60% do que a aderência lateral tiraria, senão o carro
  // perde toda a velocidade em poucos segundos de curva e não consegue emendar o drift
  const sp1 = Math.hypot(nvf, nvl);
  if (sp1 > 0.01) { const k = (sp1 + (sp0 - sp1) * 0.6) / sp1; nvf *= k; nvl *= k; }
  s.vx = nvf * nfx + nvl * nlx;
  s.vy = nvf * nfy + nvl * nly;
  const top = vMax * 1.08, spNow = Math.hypot(s.vx, s.vy); // teto de velocidade pela potência
  if (spNow > top) { s.vx *= top / spNow; s.vy *= top / spNow; }
  s.x += s.vx * dt; s.y += s.vy * dt;

  // batidas: parede de fora e cone do meio
  const dist = Math.hypot(s.x, s.y);
  let crashed = false;
  if (dist > ARENA_R - 1.5) {
    const nx = s.x / dist, ny = s.y / dist;
    s.x = nx * (ARENA_R - 1.5); s.y = ny * (ARENA_R - 1.5);
    const vn = s.vx * nx + s.vy * ny;
    if (vn > 0) { s.vx -= 1.4 * vn * nx; s.vy -= 1.4 * vn * ny; }
    crashed = true;
  }
  for (const c of s.cones) {
    const dx = s.x - c.x, dy = s.y - c.y;
    const dc = Math.hypot(dx, dy);
    if (dc < c.r + 1.5) {
      const nx = (dx || 0.001) / (dc || 0.001), ny = dy / (dc || 0.001);
      s.x = c.x + nx * (c.r + 1.5); s.y = c.y + ny * (c.r + 1.5);
      const vn = s.vx * nx + s.vy * ny;
      if (vn < 0) { s.vx -= 1.4 * vn * nx; s.vy -= 1.4 * vn * ny; }
      crashed = true;
    }
  }
  if (crashed) {
    if (s.hitFlash <= 0) s.hits += 1; // encostado na parede conta uma batida só
    s.hitFlash = 0.5;
    s.pending = 0; s.bonus = 0; s.driftT = 0; s.mult = 1; s.idle = 0; s.drifting = false;
    s.vx *= 0.55; s.vy *= 0.55;
  }

  // derrapagem
  const sf = s.vx * Math.cos(s.h) + s.vy * Math.sin(s.h);
  const sl = -s.vx * Math.sin(s.h) + s.vy * Math.cos(s.h);
  const sp = Math.hypot(s.vx, s.vy);
  const slip = sf > 0.5 ? Math.atan2(Math.abs(sl), sf) : 0;
  s.slip = slip;
  const drifting = !crashed && sp >= 7 && slip >= MIN_SLIP && slip <= MAX_SLIP;
  s.drifting = drifting;
  s.near = false;
  if (drifting) {
    s.idle = 0; s.driftT += dt;
    s.mult = Math.min(5, 1 + Math.floor(s.driftT / 1.5));
    s.pending += dt * sp * Math.min(slip, 1.0) * 18 * s.mult;
    // bônus por passar perto da parede (sem encostar): quanto mais perto, mais pontos
    const gap = ARENA_R - 1.5 - Math.hypot(s.x, s.y);
    s.near = gap >= 0 && gap < WALL_BONUS_GAP;
    if (s.near) { const extra = dt * sp * 14 * s.mult * (1 - gap / WALL_BONUS_GAP); s.pending += extra; s.bonus += extra; }
  } else if (s.pending > 0) {
    s.idle += dt;
    if (s.idle >= BANK_DELAY) s = bank(s);
  }
  s.hitFlash = Math.max(0, s.hitFlash - dt);
  s.t += dt;
  if (s.t >= RUN_SECONDS) { s = bank({ ...s, t: RUN_SECONDS }); s.done = true; }
  return s;
}

export function verdict(points: number): string {
  if (points >= 15000) return 'Lenda do drift';
  if (points >= 8000) return 'Drift de campeonato';
  if (points >= 3000) return 'Mandou bem';
  if (points >= 800) return 'Pegando o jeito';
  return 'Aquecendo os pneus';
}

export const formatPoints = (n: number) => n.toLocaleString('pt-BR');

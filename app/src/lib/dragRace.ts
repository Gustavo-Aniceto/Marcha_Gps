// Arrancada virtual (¼ de milha, 402 m). Jogo de ritmo: reação no sinal + troca de marcha na hora certa.
// Corre com o carro da pessoa: a potência (cv) da ficha muda a aceleração; a habilidade (reação e troca na faixa verde)
// continua decidindo. Nada vem do GPS nem da velocidade real (regra: nada que premie velocidade na rua). Puro.

export const TRACK_M = 402;
export const GEAR_COUNT = 5;
/** velocidade (m/s) em que cada marcha chega na rotação máxima */
const V_REDLINE = [26, 41, 56, 72, 90];
/** aceleração máxima (m/s²) de cada marcha, na rotação ideal */
const A_PEAK = [12.5, 9.4, 7.4, 6.0, 4.9];
const DRAG = 0.00035;
/** troca na faixa verde é rápida; fora dela perde tempo */
export const SHIFT_LOSS_S = 0.08;
export const SHIFT_LOSS_BAD_S = 0.18;
/** faixa verde do conta-giros (fração da rotação máxima) */
export const GREEN_ZONE: [number, number] = [0.82, 0.95];
/** tempos fora disso o banco recusa (só dá pra chegar lá mexendo no app) */
export const DRAG_MIN_MS = 7000;
/** potência usada no jogo: limita o que dá pra declarar na ficha (1000 cv) e o mínimo (40 cv); 400 cv é a referência */
export const HP_MIN = 40, HP_MAX = 1000, HP_REF = 400, HP_DEFAULT = 150;
export const clampHp = (hp: number | null | undefined) => Math.min(HP_MAX, Math.max(HP_MIN, Math.round(hp && hp > 0 ? hp : HP_DEFAULT)));
const A_GRIP = 11.5; // m/s²: o pneu não passa disso (≈1,2 g), então potência demais não adianta na saída
export const DRAG_MAX_MS = 60000;

export interface RaceState {
  t: number;          // s desde que o carro saiu
  d: number;          // m percorridos
  v: number;          // m/s
  gear: number;       // 0..4
  lock: number;       // s restantes de troca de marcha (sem força)
  rpm: number;        // 0..1
  done: boolean;
  limiter: boolean;   // batendo no corte de giro
}

export const newRace = (): RaceState => ({ t: 0, d: 0, v: 0, gear: 0, lock: 0, rpm: 0.3, done: false, limiter: false });

// curva de força: sobe até ~90%, cai rápido perto do corte de giro (passar da hora também custa)
const eff = (r: number) => (r < 0.9 ? Math.max(0.35, 1 - 4 * (0.9 - r) * (0.9 - r)) : Math.max(0.3, 1 - 8 * Math.max(0, r - 0.93)));

export function step(s: RaceState, dt: number, hp: number = HP_REF): RaceState {
  if (s.done) return s;
  let { v, lock } = s;
  const g = s.gear;
  let rpm = Math.min(1, v / V_REDLINE[g]);
  let limiter = false;
  if (lock > 0) {
    lock = Math.max(0, lock - dt);
    v = Math.max(0, v - 0.6 * dt);
  } else if (rpm >= 1) {
    limiter = true; // corte de giro: sem força até trocar
    v = Math.max(0, v - DRAG * v * v * dt);
  } else {
    const rEff = g === 0 ? Math.max(rpm, 0.6) : rpm; // arrancando, a embreagem patina e segura o giro
    const a = Math.min(A_GRIP, A_PEAK[g] * (clampHp(hp) / HP_REF) * eff(rEff)) - DRAG * v * v;
    v = Math.min(V_REDLINE[g], v + a * dt);
  }
  rpm = Math.min(1, v / V_REDLINE[g]);
  const d = s.d + v * dt;
  const t = s.t + dt;
  if (d >= TRACK_M) {
    const over = (d - TRACK_M) / Math.max(v, 0.1); // tira o excesso do último passo
    return { ...s, t: t - over, d: TRACK_M, v, lock, rpm, done: true, limiter };
  }
  return { ...s, t, d, v, lock, rpm, limiter };
}

/** Troca pra próxima marcha (ignora se já está na última ou ainda trocando). */
export function shiftUp(s: RaceState): RaceState {
  if (s.done || s.gear >= GEAR_COUNT - 1 || s.lock > 0) return s;
  const gear = s.gear + 1;
  return { ...s, gear, lock: inGreen(s.rpm) ? SHIFT_LOSS_S : SHIFT_LOSS_BAD_S, rpm: Math.min(1, s.v / V_REDLINE[gear]), limiter: false };
}

export const inGreen = (rpm: number) => rpm >= GREEN_ZONE[0] && rpm <= GREEN_ZONE[1];

/** Tempo (ms) de uma corrida em que a pessoa troca sempre que a rotação passa de `at` (serve pra teste e pra IA do rival). */
export function raceTimeMs(at: number | number[], reactionMs = 0, hp: number = HP_REF): number {
  let s = newRace();
  const dt = 1 / 240;
  let n = 0;
  while (!s.done && n++ < 240 * 60) {
    const thr = Array.isArray(at) ? at[Math.min(s.gear, at.length - 1)] : at;
    if (s.rpm >= thr) s = shiftUp(s);
    s = step(s, dt, hp);
  }
  return Math.round(s.t * 1000 + reactionMs);
}

export type DragVerdict = { label: string; tone: 'bom' | 'ok' | 'ruim' };
/** Largada: tempo de reação em ms desde o verde (null = queimou a largada). */
export function reactionVerdict(ms: number | null): DragVerdict {
  if (ms == null) return { label: 'Queimou a largada', tone: 'ruim' };
  if (ms < 250) return { label: 'Largada perfeita', tone: 'bom' };
  if (ms < 450) return { label: 'Boa largada', tone: 'ok' };
  return { label: 'Largada lenta', tone: 'ruim' };
}

/** Posição (m) de um "fantasma" que termina em `etMs`, pra animar o rival do ranking (só visual). */
export function ghostDistance(etMs: number, tMs: number): number {
  const p = Math.max(0, Math.min(1, tMs / etMs));
  return TRACK_M * Math.pow(p, 1.55);
}

export const formatEt = (ms: number) => `${(ms / 1000).toFixed(3).replace('.', ',')} s`;

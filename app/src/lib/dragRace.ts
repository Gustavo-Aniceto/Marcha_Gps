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
/** Tempo com a embreagem pisada (sem força) em cada troca. Câmbio manual de arrancada: ~0,07 s na hora certa. */
export const SHIFT_LOSS_S = 0.08;
export const SHIFT_LOSS_BAD_S = 0.18;
export type ShiftQuality = 'perfeita' | 'boa' | 'cedo' | 'muito_cedo' | 'tarde';
/** Como foi a troca, pela rotação em que a pessoa trocou: perto do pico de potência é perfeita; baixa demais o motor
 *  cai fora da faixa de força (e a próxima marcha encosta sem torque); passou do corte, perdeu tempo no limitador. */
export function shiftQuality(rpm: number, limiter = false): ShiftQuality {
  if (limiter || rpm > 0.97) return 'tarde';
  if (rpm >= 0.88) return 'perfeita';
  if (rpm >= 0.82) return 'boa';
  if (rpm >= 0.62) return 'cedo';
  return 'muito_cedo';
}
export const SHIFT_LOCK_S: Record<ShiftQuality, number> = { perfeita: 0.07, boa: 0.1, cedo: 0.16, muito_cedo: 0.24, tarde: 0.2 };
export const SHIFT_LABEL: Record<ShiftQuality, string> = {
  perfeita: 'TROCA PERFEITA', boa: 'BOA TROCA', cedo: 'CEDO DEMAIS', muito_cedo: 'MUITO CEDO — motor sem força', tarde: 'TARDE — bateu no corte',
};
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
  len: number;        // m da pista (1/8, 1/4 ou 1/2 milha)
  rpm: number;        // 0..1
  done: boolean;
  limiter: boolean;   // batendo no corte de giro
  lastShift: ShiftQuality | null; // última troca (a tela mostra o aviso por um instante)
  lastShiftT: number;             // t da última troca
  rpmFrom: number;    // giro de quando pisou a embreagem (o motor cai até casar com a próxima marcha)
  lockTotal: number;  // duração da troca em andamento
}

export const newRace = (len: number = TRACK_M): RaceState => ({ len, t: 0, d: 0, v: 0, gear: 0, lock: 0, rpm: 0.3, done: false, limiter: false, lastShift: null, lastShiftT: -9, rpmFrom: 0.3, lockTotal: 0 });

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
    v = Math.max(0, v - (0.5 + DRAG * v * v) * dt); // embreagem pisada: só arrasto e atrito, sem força
  } else if (rpm >= 1) {
    limiter = true; // corte de giro: sem força até trocar
    v = Math.max(0, v - DRAG * v * v * dt);
  } else {
    const rEff = g === 0 ? Math.max(rpm, 0.6) : rpm; // arrancando, a embreagem patina e segura o giro
    const a = Math.min(A_GRIP, A_PEAK[g] * (clampHp(hp) / HP_REF) * eff(rEff)) - DRAG * v * v;
    v = Math.min(V_REDLINE[g], v + a * dt);
  }
  const target = Math.min(1, v / V_REDLINE[g]);
  if (lock > 0 && s.lockTotal > 0) {
    // com a embreagem pisada o motor cai (ou sobe) até casar com a nova marcha, em vez de pular de uma vez
    const k = 1 - lock / s.lockTotal;
    rpm = s.rpmFrom + (target - s.rpmFrom) * Math.min(1, k * 1.15);
  } else {
    rpm = target;
  }
  if (limiter) rpm = 0.955 + 0.045 * (Math.floor(s.t * 24) % 2); // o corte de giro faz o ponteiro tremer
  const d = s.d + v * dt;
  const t = s.t + dt;
  if (d >= s.len) {
    const over = (d - s.len) / Math.max(v, 0.1); // tira o excesso do último passo
    return { ...s, t: t - over, d: s.len, v, lock, rpm, done: true, limiter };
  }
  return { ...s, t, d, v, lock, rpm, limiter };
}

/** Troca pra próxima marcha (ignora se já está na última ou ainda trocando). */
export function shiftUp(s: RaceState): RaceState {
  if (s.done || s.gear >= GEAR_COUNT - 1 || s.lock > 0) return s;
  const gear = s.gear + 1;
  const q = shiftQuality(s.rpm, s.limiter);
  const lock = SHIFT_LOCK_S[q];
  return { ...s, gear, lock, lockTotal: lock, rpmFrom: Math.min(1, s.rpm), lastShift: q, lastShiftT: s.t, rpm: Math.min(1, s.rpm), limiter: false };
}

export const inGreen = (rpm: number) => rpm >= GREEN_ZONE[0] && rpm <= GREEN_ZONE[1];

/** Tempo (ms) de uma corrida em que a pessoa troca sempre que a rotação passa de `at` (serve pra teste e pra IA do rival). */
export function raceTimeMs(at: number | number[], reactionMs = 0, hp: number = HP_REF, len: number = TRACK_M): number {
  let s = newRace(len);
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
export function ghostDistance(etMs: number, tMs: number, len: number = TRACK_M): number {
  const p = Math.max(0, Math.min(1, tMs / etMs));
  return len * Math.pow(p, 1.55);
}

export const formatEt = (ms: number) => `${(ms / 1000).toFixed(3).replace('.', ',')} s`;

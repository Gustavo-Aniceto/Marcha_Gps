// Modo exibição do Diagnóstico (painel esportivo): quais relógios aparecem, escalas, faixas de cor, picos e alertas.
// Tudo puro (sem tela) pra testar. Velocidade NÃO entra: ela nem é lida do carro (regra da casa).
import type { Live } from './obd.ts';

export type Tone = 'cold' | 'ok' | 'warn' | 'bad';
export interface Zone { from: number; to: number; tone: Tone }
export interface GaugeSpec {
  key: keyof Live; label: string; short: string; unit: string;
  min: number; max: number; decimals: number; zones: Zone[];
  /** marcas do relógio: de quanto em quanto, e quanto dividir o número mostrado (rpm: 1000 → "6"). */
  tickStep: number; tickDiv?: number;
}

export const TONE_COLOR: Record<Tone, string> = { cold: '#6EC1FF', ok: '#C9EE62', warn: '#FFB020', bad: '#FF4D4D' };

export const GAUGES: Record<keyof Live, GaugeSpec> = {
  rpm: { key: 'rpm', label: 'Rotação', short: 'RPM', unit: 'rpm', min: 0, max: 8000, decimals: 0, tickStep: 1000, tickDiv: 1000,
    zones: [{ from: 0, to: 6000, tone: 'ok' }, { from: 6000, to: 8000, tone: 'bad' }] },
  coolantC: { key: 'coolantC', label: 'Temperatura da água', short: 'ÁGUA', unit: '°C', min: 40, max: 130, decimals: 0, tickStep: 20,
    zones: [{ from: 40, to: 70, tone: 'cold' }, { from: 70, to: 100, tone: 'ok' }, { from: 100, to: 110, tone: 'warn' }, { from: 110, to: 130, tone: 'bad' }] },
  oilC: { key: 'oilC', label: 'Temperatura do óleo', short: 'ÓLEO', unit: '°C', min: 40, max: 150, decimals: 0, tickStep: 20,
    zones: [{ from: 40, to: 70, tone: 'cold' }, { from: 70, to: 120, tone: 'ok' }, { from: 120, to: 135, tone: 'warn' }, { from: 135, to: 150, tone: 'bad' }] },
  batteryV: { key: 'batteryV', label: 'Tensão da bateria', short: 'BATERIA', unit: 'V', min: 10, max: 16, decimals: 1, tickStep: 1,
    zones: [{ from: 10, to: 11.8, tone: 'bad' }, { from: 11.8, to: 12.2, tone: 'warn' }, { from: 12.2, to: 15, tone: 'ok' }, { from: 15, to: 16, tone: 'bad' }] },
  fuelLevelPct: { key: 'fuelLevelPct', label: 'Nível de combustível', short: 'COMB.', unit: '%', min: 0, max: 100, decimals: 0, tickStep: 25,
    zones: [{ from: 0, to: 10, tone: 'bad' }, { from: 10, to: 20, tone: 'warn' }, { from: 20, to: 100, tone: 'ok' }] },
  loadPct: { key: 'loadPct', label: 'Carga do motor', short: 'CARGA', unit: '%', min: 0, max: 100, decimals: 0, tickStep: 25,
    zones: [{ from: 0, to: 100, tone: 'ok' }] },
  throttlePct: { key: 'throttlePct', label: 'Borboleta', short: 'BORBOLETA', unit: '%', min: 0, max: 100, decimals: 0, tickStep: 25,
    zones: [{ from: 0, to: 100, tone: 'ok' }] },
  intakeC: { key: 'intakeC', label: 'Ar de admissão', short: 'AR ADM.', unit: '°C', min: 0, max: 90, decimals: 0, tickStep: 30,
    zones: [{ from: 0, to: 50, tone: 'ok' }, { from: 50, to: 65, tone: 'warn' }, { from: 65, to: 90, tone: 'bad' }] },
  stft: { key: 'stft', label: 'Correção curta (combustível)', short: 'CORR. CURTA', unit: '%', min: -25, max: 25, decimals: 1, tickStep: 25,
    zones: [{ from: -25, to: -20, tone: 'bad' }, { from: -20, to: -10, tone: 'warn' }, { from: -10, to: 10, tone: 'ok' }, { from: 10, to: 20, tone: 'warn' }, { from: 20, to: 25, tone: 'bad' }] },
  ltft: { key: 'ltft', label: 'Correção longa (combustível)', short: 'CORR. LONGA', unit: '%', min: -25, max: 25, decimals: 1, tickStep: 25,
    zones: [{ from: -25, to: -20, tone: 'bad' }, { from: -20, to: -10, tone: 'warn' }, { from: -10, to: 10, tone: 'ok' }, { from: 10, to: 20, tone: 'warn' }, { from: 20, to: 25, tone: 'bad' }] },
  mapKpa: { key: 'mapKpa', label: 'Pressão do coletor', short: 'COLETOR', unit: 'kPa', min: 0, max: 255, decimals: 0, tickStep: 50,
    zones: [{ from: 0, to: 255, tone: 'ok' }] },
  mafGs: { key: 'mafGs', label: 'Fluxo de ar (MAF)', short: 'MAF', unit: 'g/s', min: 0, max: 200, decimals: 1, tickStep: 50,
    zones: [{ from: 0, to: 200, tone: 'ok' }] },
};

/** Ordem em que os relógios menores ocupam os lugares do painel. */
const DIAL_ORDER: (keyof Live)[] = ['coolantC', 'batteryV', 'fuelLevelPct', 'oilC', 'loadPct', 'throttlePct'];
const TILE_ORDER: (keyof Live)[] = ['loadPct', 'throttlePct', 'oilC', 'intakeC', 'stft', 'ltft', 'mapKpa', 'mafGs', 'fuelLevelPct', 'batteryV', 'coolantC'];

/** Posição do ponteiro de 0 a 1 (presa nas pontas). */
export function fraction(spec: GaugeSpec, v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, (v - spec.min) / (spec.max - spec.min)));
}

export function toneOf(spec: GaugeSpec, v: number | undefined): Tone {
  if (v == null || !Number.isFinite(v)) return 'ok';
  const z = spec.zones.find((x) => v >= x.from && v < x.to) ?? spec.zones[spec.zones.length - 1];
  return z.tone;
}

/** Número em português (vírgula), com as casas do relógio. */
export function fmt(spec: GaugeSpec, v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return '–';
  return v.toFixed(spec.decimals).replace('.', ',');
}

export interface DashLayout { main: GaugeSpec | null; dials: GaugeSpec[]; tiles: GaugeSpec[] }

/** O que o carro informou decide o painel: rotação grande no meio (se houver), até 4 relógios menores e o resto em números. */
export function dashLayout(live: Live, maxDials = 4): DashLayout {
  const has = (k: keyof Live) => live[k] != null;
  const main = has('rpm') ? GAUGES.rpm : null;
  const dialKeys = DIAL_ORDER.filter(has);
  const mainFromDial = !main && dialKeys.length ? dialKeys.shift()! : null;
  const dials = dialKeys.slice(0, maxDials);
  const used = new Set<keyof Live>([...(main ? ['rpm' as const] : []), ...(mainFromDial ? [mainFromDial] : []), ...dials]);
  const tiles = TILE_ORDER.filter((k) => has(k) && !used.has(k));
  return { main: main ?? (mainFromDial ? GAUGES[mainFromDial] : null), dials: dials.map((k) => GAUGES[k]), tiles: tiles.map((k) => GAUGES[k]) };
}

export interface Peaks { rpmMax?: number; coolantMax?: number; batteryMin?: number; loadMax?: number }

/** Maiores/menores valores desde que o painel abriu (ficam só na tela; não vão pro banco). */
export function updatePeaks(p: Peaks, live: Live): Peaks {
  const out = { ...p };
  if (live.rpm != null) out.rpmMax = Math.max(out.rpmMax ?? 0, live.rpm);
  if (live.coolantC != null) out.coolantMax = Math.max(out.coolantMax ?? -Infinity, live.coolantC);
  if (live.batteryV != null) out.batteryMin = Math.min(out.batteryMin ?? Infinity, live.batteryV);
  if (live.loadPct != null) out.loadMax = Math.max(out.loadMax ?? 0, live.loadPct);
  return out;
}

export interface DashAlert { level: 'warn' | 'bad'; text: string }

/** Avisos que aparecem na faixa de cima do painel. */
export function dashAlerts(live: Live): DashAlert[] {
  const out: DashAlert[] = [];
  if (live.coolantC != null && live.coolantC >= 110) out.push({ level: 'bad', text: `Água a ${live.coolantC} °C: pare em local seguro e desligue o motor.` });
  else if (live.coolantC != null && live.coolantC >= 100) out.push({ level: 'warn', text: `Água esquentando (${live.coolantC} °C). Fique de olho.` });
  if (live.oilC != null && live.oilC >= 135) out.push({ level: 'bad', text: `Óleo muito quente (${live.oilC} °C).` });
  if (live.batteryV != null && live.rpm != null && live.rpm > 900 && live.batteryV < 12.2) out.push({ level: 'warn', text: `Tensão baixa com o motor ligado (${String(live.batteryV).replace('.', ',')} V): o alternador pode não estar carregando.` });
  if (live.batteryV != null && live.batteryV > 15) out.push({ level: 'warn', text: `Tensão alta (${String(live.batteryV).replace('.', ',')} V): pode estar sobrecarregando a bateria.` });
  if (live.fuelLevelPct != null && live.fuelLevelPct <= 10) out.push({ level: 'warn', text: `Combustível no fim (${live.fuelLevelPct}%).` });
  return out;
}

// --- geometria dos relógios (270° abertos embaixo, como os de painel) ---
export const ARC_START = 135, ARC_SWEEP = 270;
const rad = (a: number) => (a * Math.PI) / 180;
export function arcPoint(cx: number, cy: number, r: number, f: number): [number, number] {
  const a = rad(ARC_START + ARC_SWEEP * f);
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}
export function arcPath(cx: number, cy: number, r: number, f1: number, f2: number): string {
  const [x1, y1] = arcPoint(cx, cy, r, f1), [x2, y2] = arcPoint(cx, cy, r, f2);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${(f2 - f1) * ARC_SWEEP > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
/** Marcas do relógio: posição (0-1) e o número a mostrar. */
export function ticks(spec: GaugeSpec): { f: number; label: string }[] {
  const out: { f: number; label: string }[] = [];
  const start = Math.ceil(spec.min / spec.tickStep) * spec.tickStep;
  for (let v = start; v <= spec.max + 1e-9; v += spec.tickStep) {
    out.push({ f: (v - spec.min) / (spec.max - spec.min), label: String(Math.round(v / (spec.tickDiv ?? 1))) });
  }
  return out;
}

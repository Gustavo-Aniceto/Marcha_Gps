// Cuidados do carro: óleo, filtros, pastilhas, bateria... por km e/ou por tempo. Puro, com testes.
// A conta é a mesma de `maintenance_state()` no banco (que cria os avisos): mantenha as duas iguais.
import { addDays, brDate } from './carProject.ts';

export type MaintKind = 'oleo' | 'filtro_oleo' | 'filtro_ar' | 'filtro_cabine' | 'filtro_comb' | 'pastilhas' | 'discos' | 'fluido_freio'
  | 'bateria' | 'velas' | 'correia' | 'arrefecimento' | 'pneus' | 'alinhamento' | 'revisao' | 'outro';

/** Sugestões de intervalo (a pessoa pode mudar; o manual do carro manda). */
export const MAINT_PRESETS: { id: MaintKind; label: string; km: number | null; days: number | null }[] = [
  { id: 'oleo', label: 'Óleo do motor', km: 10000, days: 365 },
  { id: 'filtro_oleo', label: 'Filtro de óleo', km: 10000, days: 365 },
  { id: 'filtro_ar', label: 'Filtro de ar', km: 15000, days: 365 },
  { id: 'filtro_cabine', label: 'Filtro do ar-condicionado', km: 15000, days: 365 },
  { id: 'filtro_comb', label: 'Filtro de combustível', km: 20000, days: 730 },
  { id: 'pastilhas', label: 'Pastilhas de freio', km: 30000, days: null },
  { id: 'discos', label: 'Discos de freio', km: 60000, days: null },
  { id: 'fluido_freio', label: 'Fluido de freio', km: null, days: 730 },
  { id: 'bateria', label: 'Bateria 12V', km: null, days: 1095 },
  { id: 'velas', label: 'Velas de ignição', km: 30000, days: 1095 },
  { id: 'correia', label: 'Correia dentada', km: 60000, days: 1825 },
  { id: 'arrefecimento', label: 'Líquido de arrefecimento', km: 40000, days: 730 },
  { id: 'pneus', label: 'Pneus', km: 40000, days: 1825 },
  { id: 'alinhamento', label: 'Alinhamento e balanceamento', km: 10000, days: 365 },
  { id: 'revisao', label: 'Revisão geral', km: 10000, days: 365 },
];
export const maintLabel = (kind: string, title?: string | null) => title?.trim() || MAINT_PRESETS.find((p) => p.id === kind)?.label || 'Cuidado';

export interface MaintItem {
  id: string; kind: string; title: string;
  interval_km: number | null; interval_days: number | null; last_km: number | null; last_on: string | null;
}
export type MaintState = 'vencida' | 'em_breve' | 'em_dia' | 'sem_registro';
export interface MaintStatus {
  state: MaintState;
  kmLeft: number | null;     // negativo = passou
  daysLeft: number | null;
  dueKm: number | null;
  dueOn: string | null;
  text: string;              // "Passou 500 km", "Faltam 800 km"...
}

const fmtN = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const diffDays = (a: string, b: string) => { // b - a, em dias
  const [ya, ma, da] = a.split('-').map(Number), [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
};
/** "em breve": faltam até 10% do intervalo (km: entre 300 e 1.000; dias: entre 7 e 30). */
export const soonKm = (interval: number) => Math.min(1000, Math.max(300, Math.round(interval * 0.1)));
export const soonDays = (interval: number) => Math.min(30, Math.max(7, Math.round(interval * 0.1)));

export function maintenanceStatus(it: MaintItem, currentKm: number | null, today: string): MaintStatus {
  const dueKm = it.interval_km != null && it.last_km != null ? it.last_km + it.interval_km : null;
  const dueOn = it.interval_days != null && it.last_on ? addDays(it.last_on, it.interval_days) : null;
  const kmLeft = dueKm != null && currentKm != null ? dueKm - currentKm : null;
  const daysLeft = dueOn ? diffDays(today, dueOn) : null;
  const base = { kmLeft, daysLeft, dueKm, dueOn };
  if (kmLeft == null && daysLeft == null) {
    return { state: 'sem_registro', ...base, text: it.last_km == null && it.last_on == null ? 'Sem registro. Marque quando fez a última vez.' : 'Atualize o km pra acompanhar.' };
  }
  const over = (kmLeft != null && kmLeft <= 0) || (daysLeft != null && daysLeft <= 0);
  const soon = (kmLeft != null && it.interval_km != null && kmLeft <= soonKm(it.interval_km))
            || (daysLeft != null && it.interval_days != null && daysLeft <= soonDays(it.interval_days));
  const state: MaintState = over ? 'vencida' : soon ? 'em_breve' : 'em_dia';
  const parts: string[] = [];
  if (state === 'vencida') {
    if (kmLeft != null && kmLeft <= 0) parts.push(`Passou ${fmtN(kmLeft)} km`);
    if (daysLeft != null && daysLeft <= 0) parts.push(daysLeft === 0 ? 'Vence hoje' : `Venceu há ${fmtN(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'dia' : 'dias'}`);
  } else {
    if (kmLeft != null) parts.push(`Faltam ${fmtN(kmLeft)} km`);
    if (daysLeft != null) parts.push(daysLeft === 1 ? 'Vence amanhã' : `Vence em ${fmtN(daysLeft)} dias`);
  }
  return { state, ...base, text: parts.join(' · ') };
}

export const STATE_LABEL: Record<MaintState, string> = { vencida: 'Vencida', em_breve: 'Em breve', em_dia: 'Em dia', sem_registro: 'Sem registro' };
export const GROUP_LABEL: Record<MaintState, string> = { vencida: 'Agora', em_breve: 'Em breve', em_dia: 'Em dia', sem_registro: 'Sem registro' };
const ORDER: MaintState[] = ['vencida', 'em_breve', 'em_dia', 'sem_registro'];

/** Agrupa por urgência (Agora, Em breve, Em dia, Sem registro); dentro do grupo, o mais urgente primeiro. */
export function groupMaintenance(items: MaintItem[], currentKm: number | null, today: string): { state: MaintState; label: string; rows: { item: MaintItem; st: MaintStatus }[] }[] {
  const rows = items.map((item) => ({ item, st: maintenanceStatus(item, currentKm, today) }));
  const urgency = (r: { st: MaintStatus }) => Math.min(r.st.kmLeft != null && r.st.dueKm != null ? r.st.kmLeft / 100 : Infinity, r.st.daysLeft ?? Infinity);
  return ORDER.map((state) => ({
    state, label: GROUP_LABEL[state],
    rows: rows.filter((r) => r.st.state === state).sort((a, b) => urgency(a) - urgency(b) || a.item.title.localeCompare(b.item.title, 'pt-BR')),
  })).filter((g) => g.rows.length > 0);
}

/** Quantos itens precisam de atenção (vencida + em breve). */
export const attentionCount = (items: MaintItem[], currentKm: number | null, today: string) =>
  items.filter((i) => { const s = maintenanceStatus(i, currentKm, today).state; return s === 'vencida' || s === 'em_breve'; }).length;

/** Próxima data/km do item numa linha pro cartão: "Próxima: 91.000 km ou 10/12/2027". */
export function nextText(st: MaintStatus): string {
  const p: string[] = [];
  if (st.dueKm != null) p.push(`${fmtN(st.dueKm)} km`);
  if (st.dueOn) p.push(brDate(st.dueOn));
  return p.length ? `Próxima: ${p.join(' ou ')}` : '';
}

export function parseKm(text: string): number | null {
  const d = text.replace(/\D/g, '');
  if (!d) return null;
  const n = Number(d);
  return n >= 0 && n <= 2000000 ? n : null;
}

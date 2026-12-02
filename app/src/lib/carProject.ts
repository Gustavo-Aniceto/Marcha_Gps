// Ficha do carro, modificações (fases, previsto x realizado) e gastos. Puro, com testes.
// Dinheiro sempre em centavos (inteiro), nunca em ponto flutuante.

// ---------------------------------------------------------------------------
// Dinheiro e datas
// ---------------------------------------------------------------------------
/** "R$ 1.234,56", "1234,5", "1.234", "12.5" → centavos. Vazio/ruim → null. */
export function parseBRL(text: string): number | null {
  let t = text.replace(/R\$/gi, '').replace(/\s/g, '');
  if (!t || !/^[0-9.,]+$/.test(t)) return null;
  if (t.includes(',')) {
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, '');          // 1.234 ou 12.345.678 = milhar
  }
  if ((t.match(/\./g) ?? []).length > 1) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** 123456 → "R$ 1.234,56"; sem centavos quando for redondo e `short`. */
export function formatBRL(cents: number, short = false): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100), c = abs % 100;
  const int = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const body = short && c === 0 ? int : `${int},${String(c).padStart(2, '0')}`;
  return `${neg ? '-' : ''}R$ ${body}`;
}

/** Preço da tabela FIPE ("R$ 54.900,00") → centavos. */
export function fipeCents(price: string | null | undefined): number | null {
  return price ? parseBRL(price) : null;
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
/** Data local como AAAA-MM-DD. */
export function isoDate(d: Date): string { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}
/** "05/12/2026" ou "5/12" (ano atual) → AAAA-MM-DD; data impossível ou no futuro distante → null. */
export function parseBrDate(text: string, today: Date = new Date()): string | null {
  const m = text.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2}|\d{4}))?$/);
  if (!m) return null;
  const day = Number(m[1]), mon = Number(m[2]);
  let year = m[3] ? Number(m[3]) : today.getFullYear();
  if (m[3] && m[3].length === 2) year += 2000;
  const d = new Date(year, mon - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== mon - 1 || d.getDate() !== day) return null;
  if (d.getTime() > today.getTime() + 2 * 86400000) return null;   // gasto é do que já aconteceu
  if (year < 1990) return null;
  return isoDate(d);
}
export function brDate(iso: string): string { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const monthKey = (iso: string) => iso.slice(0, 7);
export function monthLabel(key: string): string { const [y, m] = key.split('-').map(Number); return `${MESES[m - 1]} ${y}`; }
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}
/** Primeiro dia do mês e primeiro do próximo (pra filtrar por data). */
export function monthRange(key: string): { from: string; to: string } { return { from: `${key}-01`, to: `${shiftMonth(key, 1)}-01` }; }

// ---------------------------------------------------------------------------
// Gastos
// ---------------------------------------------------------------------------
export type ExpenseKind = 'combustivel' | 'manutencao' | 'seguro' | 'imposto' | 'pedagio' | 'estacionamento' | 'lavagem' | 'multa' | 'outro';
export const EXPENSE_KINDS: { id: ExpenseKind; label: string }[] = [
  { id: 'combustivel', label: 'Combustível' },
  { id: 'manutencao', label: 'Manutenção' },
  { id: 'seguro', label: 'Seguro' },
  { id: 'imposto', label: 'IPVA e taxas' },
  { id: 'pedagio', label: 'Pedágio' },
  { id: 'estacionamento', label: 'Estacionamento' },
  { id: 'lavagem', label: 'Lavagem' },
  { id: 'multa', label: 'Multa' },
  { id: 'outro', label: 'Outro' },
];
export const expenseLabel = (k: string) => EXPENSE_KINDS.find((e) => e.id === k)?.label ?? k;

export interface Expense { id: string; kind: string; amount_cents: number; spent_on: string; km: number | null; note: string | null }

/** Total por tipo, do maior pro menor, com a parte de cada um (0..1). */
export function expenseBreakdown(list: Expense[]): { total: number; rows: { kind: string; cents: number; share: number }[] } {
  const by = new Map<string, number>();
  let total = 0;
  for (const e of list) { by.set(e.kind, (by.get(e.kind) ?? 0) + e.amount_cents); total += e.amount_cents; }
  const rows = [...by].map(([kind, cents]) => ({ kind, cents, share: total ? cents / total : 0 })).sort((a, b) => b.cents - a.cents);
  return { total, rows };
}

/** Rodou N km entre o primeiro e o último abastecimento com km? Consumo não entra: só gasto por km. */
export function costPerKm(list: Expense[]): number | null {
  const kms = list.filter((e) => e.km != null).map((e) => e.km as number);
  if (kms.length < 2) return null;
  const run = Math.max(...kms) - Math.min(...kms);
  if (run < 50) return null;
  return Math.round(list.reduce((s, e) => s + e.amount_cents, 0) / run);
}

// ---------------------------------------------------------------------------
// Modificações: fases ("marchas") da preparação
// ---------------------------------------------------------------------------
export type Stage = 'base' | 'rodas' | 'suspensao' | 'estetica' | 'motor' | 'interior' | 'outro';
export type ModStatus = 'quero' | 'guardada' | 'instalada';

export const STAGES: { id: Stage; n: number; label: string; ideas: string[] }[] = [
  { id: 'base', n: 0, label: 'Base saudável', ideas: ['Revisão geral', 'Freios e pneus em dia', 'Fluido e óleo', 'Correia dentada', 'Bateria'] },
  { id: 'rodas', n: 1, label: 'Rodas e pneus', ideas: ['Rodas', 'Pneus na medida certa', 'Espaçadores', 'Calotas'] },
  { id: 'suspensao', n: 2, label: 'Suspensão', ideas: ['Rosca, fixa ou a ar', 'Alinhamento', 'Barra estabilizadora', 'Buchas'] },
  { id: 'estetica', n: 3, label: 'Estética', ideas: ['Envelopamento ou pintura', 'Iluminação', 'Faróis e lanternas', 'Aerofólio', 'Película'] },
  { id: 'motor', n: 4, label: 'Motor e escape', ideas: ['Escape', 'Filtro esportivo', 'Remap', 'Turbo', 'Intercooler'] },
  { id: 'interior', n: 5, label: 'Interior e som', ideas: ['Bancos', 'Volante', 'Som', 'Painel', 'Tapetes'] },
  { id: 'outro', n: 6, label: 'Outras', ideas: [] },
];
export const stageInfo = (id: string) => STAGES.find((s) => s.id === id) ?? STAGES[STAGES.length - 1];

export const MOD_STATUS: { id: ModStatus; label: string; short: string }[] = [
  { id: 'quero', label: 'Quero fazer', short: 'Quero' },
  { id: 'guardada', label: 'Já comprei', short: 'Guardada' },
  { id: 'instalada', label: 'No carro', short: 'No carro' },
];

export interface Mod {
  id: string; stage: string; title: string; status: ModStatus;
  planned_cents: number; spent_cents: number; shop: string | null; note: string | null; installed_on: string | null;
}

export interface ProjectTotals {
  planned: number;     // previsto (tudo que está na lista)
  spent: number;       // já gasto (comprado ou instalado)
  installedSpent: number;  // gasto só no que já está no carro (soma no valor do carro)
  remaining: number;   // ainda falta gastar do previsto (nunca negativo)
  over: number;        // estourou o previsto em itens já gastos
  progress: number;    // 0..1 de itens no carro
  counts: Record<ModStatus, number>;
}

export function projectTotals(mods: Mod[]): ProjectTotals {
  const counts: Record<ModStatus, number> = { quero: 0, guardada: 0, instalada: 0 };
  let planned = 0, spent = 0, installedSpent = 0, remaining = 0, over = 0;
  for (const m of mods) {
    counts[m.status]++;
    planned += m.planned_cents;
    spent += m.spent_cents;
    if (m.status === 'instalada') installedSpent += m.spent_cents;
    if (m.planned_cents > m.spent_cents) { if (m.status !== 'instalada') remaining += m.planned_cents - m.spent_cents; }
    else over += m.spent_cents - m.planned_cents;
  }
  return { planned, spent, installedSpent, remaining, over, progress: mods.length ? counts.instalada / mods.length : 0, counts };
}

export function modsOfStage(mods: Mod[], stage: Stage): Mod[] {
  const order: Record<ModStatus, number> = { instalada: 0, guardada: 1, quero: 2 };
  return mods.filter((m) => m.stage === stage).sort((a, b) => order[a.status] - order[b.status] || a.title.localeCompare(b.title, 'pt-BR'));
}

/** Valor real estimado do projeto: tabela FIPE + o que foi gasto no que já está instalado. */
export function projectValue(fipe: string | null | undefined, mods: Mod[]): { fipe: number | null; upgrades: number; total: number | null } {
  const f = fipeCents(fipe);
  const upgrades = mods.filter((m) => m.status === 'instalada').reduce((s, m) => s + m.spent_cents, 0);
  return { fipe: f, upgrades, total: f == null ? null : f + upgrades };
}

// ---------------------------------------------------------------------------
// "A base aguenta o sonho?"
// ---------------------------------------------------------------------------
export type BaseState = 'ok' | 'revisar' | 'nao_sei';
export const BASE_ITEMS: { id: string; label: string }[] = [
  { id: 'lataria', label: 'Lataria e ferrugem' },
  { id: 'eletrica', label: 'Parte elétrica' },
  { id: 'suspensao', label: 'Suspensão' },
  { id: 'motor', label: 'Motor e vazamentos' },
  { id: 'interior', label: 'Interior' },
];
export const BASE_STATES: { id: BaseState; label: string }[] = [
  { id: 'ok', label: 'OK' }, { id: 'revisar', label: 'Revisar' }, { id: 'nao_sei', label: 'Não sei' },
];
/** O que ficou como "Revisar" ou "Não sei" vira pendência da fase 0. */
export function basePending(check: Record<string, string> | null | undefined): string[] {
  return BASE_ITEMS.filter((i) => check?.[i.id] === 'revisar' || check?.[i.id] === 'nao_sei').map((i) => i.label);
}

// ---------------------------------------------------------------------------
// Dinamômetro
// ---------------------------------------------------------------------------
export interface Dyno { id: string; measured_on: string; power_hp: number; torque_kgfm: number | null; note: string | null }
/** Primeira medição = "antes"; a última mostra quanto o projeto ganhou. */
export function dynoGain(list: Dyno[]): { before: Dyno; now: Dyno; hp: number; pct: number } | null {
  if (list.length < 2) return null;
  const s = [...list].sort((a, b) => a.measured_on.localeCompare(b.measured_on) || 0);
  const before = s[0], now = s[s.length - 1];
  return { before, now, hp: now.power_hp - before.power_hp, pct: Math.round(((now.power_hp - before.power_hp) / before.power_hp) * 100) };
}

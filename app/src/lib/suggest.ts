// Sugestões enquanto digita o destino: primeiro o que a pessoa já tem (favoritos e recentes,
// na hora, sem internet), depois o que a busca achar. Lógica pura (testada).
import { metersBetween, kindLabel, toPlace, type SavedPlace } from './savedPlaces.ts';

export interface SugPlace { id: string; name: string; detail: string; lat: number; lon: number }
export type Suggestion = SugPlace & { tag?: string };

/** minúsculas, sem acento, espaços únicos */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function score(q: string, name: string, detail: string): number {
  const n = fold(name);
  if (n.startsWith(q)) return 3;
  if (n.split(' ').some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 1;
  return fold(detail).includes(q) ? 0.5 : 0;
}

/** Favoritos e recentes que combinam com o que foi digitado (a partir de 2 letras). */
export function matchLocal(query: string, saved: SavedPlace[], recents: SugPlace[], max = 4): Suggestion[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const out: { s: Suggestion; sc: number; bonus: number }[] = [];
  for (const sp of saved) {
    const p = toPlace(sp);
    const sc = score(q, p.name, p.detail);
    if (sc > 0) out.push({ s: { ...p, tag: kindLabel(sp.kind) }, sc, bonus: 1 });
  }
  for (const r of recents) {
    const sc = score(q, r.name, r.detail);
    if (sc > 0) out.push({ s: { ...r, tag: 'Recente' }, sc, bonus: 0 });
  }
  out.sort((a, b) => b.sc - a.sc || b.bonus - a.bonus);
  return dedupe(out.map((o) => o.s)).slice(0, max);
}

/** Tira repetidos (mesmo id ou a menos de 40 m com o mesmo nome); o primeiro fica. */
export function dedupe<T extends SugPlace>(list: T[]): T[] {
  const kept: T[] = [];
  for (const p of list) {
    const dup = kept.some((k) => k.id === p.id || (fold(k.name) === fold(p.name) && metersBetween(k, p) <= 40));
    if (!dup) kept.push(p);
  }
  return kept;
}

/** Locais primeiro, depois os da busca (sem repetir). */
export function mergeSuggestions(local: Suggestion[], remote: SugPlace[]): Suggestion[] {
  return dedupe<Suggestion>([...local, ...remote]);
}

// Favoritos e checkpoints: lugares que a pessoa marca (só dela). Lógica pura (testada).
// Tipos: 'role' = checkpoint de rolê, 'destino' = destino favorito, 'favorito' = lugar guardado.
export type SavedKind = 'favorito' | 'role' | 'destino' | 'casa' | 'trabalho';

export interface SavedPlace { id: string; name: string; detail: string | null; lat: number; lon: number; kind: SavedKind; created_at: string }

export const SAVED_KINDS: { value: SavedKind; label: string; short: string; hint: string }[] = [
  { value: 'casa', label: 'Casa', short: 'Casa', hint: 'Só uma: salvar outra troca a anterior' },
  { value: 'trabalho', label: 'Trabalho', short: 'Trabalho', hint: 'Só um: salvar outro troca o anterior' },
  { value: 'role', label: 'Checkpoint de rolê', short: 'Rolê', hint: 'Ponto de encontro da galera' },
  { value: 'destino', label: 'Destino favorito', short: 'Destino', hint: 'Lugar que você sempre vai' },
  { value: 'favorito', label: 'Favorito', short: 'Favorito', hint: 'Só guardar o lugar' },
];

export const MAX_SAVED = 100; // bate com enforce_total do banco

export function kindLabel(k: SavedKind): string {
  return SAVED_KINDS.find((x) => x.value === k)?.short ?? 'Favorito';
}

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 60);
}

/** Distância em metros (haversine). */
export function metersBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Já existe um salvo a menos de 40 m daqui? (evita salvar o mesmo lugar duas vezes) */
export function findNearby(list: SavedPlace[], p: { lat: number; lon: number }, within = 40): SavedPlace | null {
  return list.find((s) => metersBetween(s, p) <= within) ?? null;
}

/** Filtra por tipo ('todos' mostra tudo); casa e trabalho primeiro, depois rolês, depois o mais recente. */
export function filterSaved(list: SavedPlace[], kind: SavedKind | 'todos'): SavedPlace[] {
  const order: Record<SavedKind, number> = { casa: 0, trabalho: 1, role: 2, destino: 3, favorito: 4 };
  return list
    .filter((s) => kind === 'todos' || s.kind === kind)
    .slice()
    .sort((a, b) => order[a.kind] - order[b.kind] || b.created_at.localeCompare(a.created_at));
}

/** O lugar salvo vira o mesmo formato da busca, pra ir direto pra rota. */
export function toPlace(s: SavedPlace): { id: string; name: string; detail: string; lat: number; lon: number } {
  return { id: `saved:${s.id}`, name: s.name, detail: s.detail ?? kindLabel(s.kind), lat: s.lat, lon: s.lon };
}

/** Distância curta pra mostrar ao lado do lugar ("850 m", "12 km"). */
export function distanceText(m: number): string {
  if (!Number.isFinite(m)) return '';
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${m < 10000 ? (m / 1000).toFixed(1).replace('.', ',') : Math.round(m / 1000)} km`;
}

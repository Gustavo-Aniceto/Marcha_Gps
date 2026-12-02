// Roteiro com várias paradas e links pra abrir no Waze / Google Maps (lógica pura, testada).

export interface Stop { id: string; name: string; detail?: string | null; lat: number; lon: number }

/** Máximo de paradas num roteiro (o Google Maps aceita até 9 paradas no meio + o destino). */
export const MAX_STOPS = 10;

/** Põe uma parada no fim (sem repetir a mesma, e respeitando o máximo). */
export function addStop(stops: Stop[], s: Stop): Stop[] {
  if (stops.some((x) => x.id === s.id)) return stops;
  return stops.length >= MAX_STOPS ? stops : [...stops, s];
}

export function removeStop(stops: Stop[], index: number): Stop[] {
  return stops.filter((_, i) => i !== index);
}

/** Sobe (-1) ou desce (+1) uma parada na ordem. */
export function moveStop(stops: Stop[], index: number, dir: -1 | 1): Stop[] {
  const j = index + dir;
  if (index < 0 || index >= stops.length || j < 0 || j >= stops.length) return stops;
  const next = stops.slice();
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

const fix = (n: number) => Number(n.toFixed(6));
const ll = (s: { lat: number; lon: number }) => `${fix(s.lat)},${fix(s.lon)}`;

/**
 * Waze: o link só aceita UM destino. Abre navegando até a próxima parada.
 * (https://developers.google.com/waze/deeplinks)
 */
export function wazeUrl(s: { lat: number; lon: number }): string {
  return `https://waze.com/ul?ll=${encodeURIComponent(ll(s))}&navigate=yes&zoom=17`;
}

/** Google Maps: todas as paradas de uma vez (até 9 no meio + destino), saindo de onde a pessoa está. */
export function googleMapsUrl(stops: Stop[], from?: { lat: number; lon: number } | null): string | null {
  if (!stops.length) return null;
  const list = stops.slice(0, MAX_STOPS);
  const dest = list[list.length - 1];
  const mid = list.slice(0, -1);
  const p = new URLSearchParams({ api: '1', destination: ll(dest), travelmode: 'driving' });
  if (from) p.set('origin', ll(from));
  if (mid.length) p.set('waypoints', mid.map(ll).join('|'));
  return `https://www.google.com/maps/dir/?${p.toString()}`;
}

/** "Parada 2 de 3" (ou null quando é um destino só). */
export function stopLabel(done: number, total: number): string | null {
  return total > 1 ? `Parada ${Math.min(done + 1, total)} de ${total}` : null;
}

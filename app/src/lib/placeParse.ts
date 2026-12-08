// Colar coordenadas ou um link de mapa na busca do destino vira o ponto na hora (sem internet e sem servidor).
// Aceita: "-23.5505, -46.6333", "23°33'S 46°38'W", links do Google Maps (@lat,lon / ?q= / !3d!4d), Apple Maps e Waze (ll=).
export interface ParsedPlace { id: string; name: string; detail: string; lat: number; lon: number }

const ok = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  && !(lat === 0 && lon === 0);

// Brasil (com folga): evita aceitar dois números quaisquer, como "12, 34", como coordenada
const inBrazilish = (lat: number, lon: number) => lat >= -35 && lat <= 6 && lon >= -75 && lon <= -28;

const NUM = '(-?\\d{1,3}(?:[.,]\\d+)?)';
const PAIR = new RegExp(`^\\s*${NUM}\\s*[,;\\s]\\s*${NUM}\\s*$`);

function dms(text: string): { lat: number; lon: number } | null {
  const re = /(\d{1,3})\s*°\s*(?:(\d{1,2})\s*['′]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*["″]\s*)?([NSLEOW])/gi;
  const found: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let v = Number(m[1]) + Number(m[2] ?? 0) / 60 + Number((m[3] ?? '0').replace(',', '.')) / 3600;
    if (/[SO W]/i.test(m[4]) && !/[NLE]/i.test(m[4])) v = -v;
    found.push(v);
  }
  return found.length === 2 ? { lat: found[0], lon: found[1] } : null;
}

function fromUrl(text: string): { lat: number; lon: number } | null {
  if (!/^https?:\/\//i.test(text.trim())) return null;
  let decoded = text.trim();
  try { decoded = decodeURIComponent(decoded); } catch { /* segue com o texto cru */ }
  const pats = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,        // ponto marcado do Google Maps (vence o @, que é só o centro da tela)
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|sll|destination|daddr|center)=(-?\d+(?:\.\d+)?)[, +](-?\d+(?:\.\d+)?)/,
    /[?&]lat=(-?\d+(?:\.\d+)?)&(?:lon|lng)=(-?\d+(?:\.\d+)?)/,
  ];
  for (const p of pats) {
    const m = p.exec(decoded);
    if (m && ok(Number(m[1]), Number(m[2]))) return { lat: Number(m[1]), lon: Number(m[2]) };
  }
  return null;
}

/** Coordenadas ou link de mapa digitados/colados → lugar. Qualquer outra coisa: null (segue pra busca normal). */
export function parsePlaceText(text: string): ParsedPlace | null {
  const t = text.trim();
  if (t.length < 5) return null;
  let c = fromUrl(t);
  if (!c) {
    const m = PAIR.exec(t);
    if (m) {
      const lat = Number(m[1].replace(',', '.')), lon = Number(m[2].replace(',', '.'));
      // "−23,5 −46,6" (vírgula decimal) cai aqui também; precisa ter casa decimal pra não confundir com número de casa
      if (/[.,]\d/.test(m[1]) && /[.,]\d/.test(m[2]) && ok(lat, lon) && inBrazilish(lat, lon)) c = { lat, lon };
    }
  }
  if (!c) { const d = dms(t); if (d && ok(d.lat, d.lon)) c = d; }
  if (!c || !ok(c.lat, c.lon)) return null;
  const lat = Math.round(c.lat * 1e6) / 1e6, lon = Math.round(c.lon * 1e6) / 1e6;
  const fmt = (v: number) => v.toFixed(5).replace('.', ',');
  return { id: `coord:${lat},${lon}`, name: 'Ponto no mapa', detail: `${fmt(lat)} · ${fmt(lon)}`, lat, lon };
}

// Busca de endereço/lugar pelo Photon (OpenStreetMap, servidor público da Komoot).
// Uso justo: o Worker guarda em cache e limita por pessoa.

// Servidores públicos do Overpass (mesmos do obstacles.ts; sem importar pra manter o arquivo sozinho)
const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

export const PHOTON_URL = 'https://photon.komoot.io/api/';

// Brasil inteiro (o app vale em todas as regiões); a posição da pessoa puxa os resultados pra perto.
export const SEARCH_BBOX = [-74.1, -33.9, -28.8, 5.4] as const; // minLon, minLat, maxLon, maxLat

export interface Place {
  id: string;
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

export function normalizeQuery(q: string): string {
  return q.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function photonUrl(q: string, bias?: { lat: number; lon: number } | null, limit = 8): string {
  const u = new URL(PHOTON_URL);
  u.searchParams.set('q', normalizeQuery(q));
  u.searchParams.set('limit', String(limit));
  u.searchParams.set('bbox', SEARCH_BBOX.join(','));
  if (bias && Number.isFinite(bias.lat) && Number.isFinite(bias.lon)) {
    // 2 casas (~1 km) basta pra puxar resultados perto e ajuda o cache
    u.searchParams.set('lat', bias.lat.toFixed(2));
    u.searchParams.set('lon', bias.lon.toFixed(2));
    u.searchParams.set('location_bias_scale', '0.4'); // o que está perto pesa mais (o padrão, 0,2, trazia cidade longe)
  }
  return u.toString();
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | number | undefined>;
}

export function parsePhoton(body: unknown): Place[] {
  const feats = (body as { features?: PhotonFeature[] })?.features;
  if (!Array.isArray(feats)) return [];
  const out: Place[] = [];
  const seen = new Set<string>();
  for (const f of feats) {
    const c = f.geometry?.coordinates;
    const p = f.properties ?? {};
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const street = p.street ? String(p.street) : '';
    const number = p.housenumber ? String(p.housenumber) : '';
    const name = p.name ? String(p.name) : street ? (number ? `${street}, ${number}` : street) : '';
    if (!name) continue;
    const parts = [
      p.name && street ? (number ? `${street}, ${number}` : street) : '',
      p.district ? String(p.district) : '',
      p.city ? String(p.city) : p.county ? String(p.county) : '',
    ].filter((x, i, a) => x && a.indexOf(x) === i && x !== name);
    const id = `${p.osm_type ?? ''}${p.osm_id ?? `${c[1].toFixed(5)},${c[0].toFixed(5)}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, detail: parts.join(' · '), lat: c[1], lon: c[0] });
  }
  return out;
}

// ---------- busca mais esperta: abreviações, número da casa e plano B ----------

const ABBREV: Record<string, string> = {
  r: 'Rua', av: 'Avenida', avn: 'Avenida', al: 'Alameda', tv: 'Travessa', trav: 'Travessa', trv: 'Travessa',
  pc: 'Praça', pç: 'Praça', pca: 'Praça', est: 'Estrada', estr: 'Estrada', rod: 'Rodovia', lgo: 'Largo',
  vd: 'Viaduto', jd: 'Jardim', vl: 'Vila', pq: 'Parque', cj: 'Conjunto', rd: 'Rodovia',
};

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "r. das flores nº 12" -> "Rua das flores 12" (abreviação só na primeira palavra; tira "nº", "s/n"). */
export function expandQuery(raw: string): string {
  let q = normalizeQuery(raw);
  q = q.replace(/\bs\/n\b/gi, '').replace(/\b(n[º°o]?\.?|num\.?|número|numero)\s*(?=\d)/gi, '');
  const m = /^([A-Za-zÀ-ÿ]{1,5})\.?(?=\s|$)/.exec(q);
  if (m) {
    const full = ABBREV[fold(m[1])] ?? ABBREV[m[1].toLowerCase()];
    if (full) q = full + q.slice(m[0].length);
  }
  q = q.replace(/[,\s]*\bcep\b[:\s]*\d{5}-?\d{3}/gi, '')          // "CEP 01310-100" no meio do endereço
       .replace(/[,\s-]+brasil$/i, '')                                // "..., Brasil"
       .replace(/\s*[-,]\s*[A-Z]{2}$/, '');                           // "... - SP" / "..., SP" no fim
  return normalizeQuery(q.replace(/\s+,/g, ','));
}

/** Acha o número da casa ("Rua X, 123 - Bairro"): devolve a consulta sem ele e o número. */
export function splitNumber(q: string): { street: string; number: string | null } {
  const m = /^(.*?[A-Za-zÀ-ÿ].*?)[,\s]+(\d{1,5})([A-Za-z])?(?=[\s,.\-–]|$)(.*)$/.exec(q);
  if (!m) return { street: q, number: null };
  const rest = m[4].replace(/^[\s,.\-–]+/, '');
  const street = normalizeQuery(`${m[1].replace(/[,\s]+$/, '')}${rest ? ' ' + rest : ''}`);
  return { street, number: m[2] };
}

/** Consultas a tentar, da melhor pra mais ampla (sem repetir). */
export function queryVariants(raw: string): { queries: string[]; number: string | null } {
  const full = expandQuery(raw);
  const { street, number } = splitNumber(full);
  const list = [full];
  if (number && street !== full) list.push(street);
  const parts = full.split(/\s*,\s*|\s+[-–]\s+/).filter(Boolean);
  if (parts.length > 2) list.push(parts.slice(0, /^\d{1,5}\b/.test(parts[1]) ? 2 : 1).join(' '));
  return { queries: list.filter((x, i, a) => x.length >= 3 && a.indexOf(x) === i), number };
}

export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export function nominatimUrl(q: string, bias?: { lat: number; lon: number } | null, limit = 6): string {
  const u = new URL(NOMINATIM_URL);
  u.searchParams.set('q', normalizeQuery(q));
  u.searchParams.set('format', 'jsonv2');
  u.searchParams.set('addressdetails', '1');
  u.searchParams.set('countrycodes', 'br');
  u.searchParams.set('accept-language', 'pt-BR');
  u.searchParams.set('limit', String(limit));
  if (bias && Number.isFinite(bias.lat) && Number.isFinite(bias.lon)) {
    const lat = +bias.lat.toFixed(2), lon = +bias.lon.toFixed(2), d = 0.4; // ~40 km: puxa pra perto, sem excluir o resto
    u.searchParams.set('viewbox', `${lon - d},${lat + d},${lon + d},${lat - d}`);
  }
  return u.toString();
}

interface NominatimItem {
  osm_type?: string; osm_id?: number; lat?: string; lon?: string; name?: string; display_name?: string;
  address?: Record<string, string | undefined>;
}

export function parseNominatim(body: unknown): Place[] {
  if (!Array.isArray(body)) return [];
  const out: Place[] = [];
  const seen = new Set<string>();
  for (const it of body as NominatimItem[]) {
    const lat = Number(it.lat), lon = Number(it.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const a = it.address ?? {};
    const road = a.road ?? a.pedestrian ?? a.footway ?? a.path ?? '';
    const number = a.house_number ?? '';
    const name = it.name || (road ? (number ? `${road}, ${number}` : road) : '');
    if (!name) continue;
    const parts = [
      it.name && road ? (number ? `${road}, ${number}` : road) : '',
      a.suburb ?? a.neighbourhood ?? a.quarter ?? '',
      a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? '',
    ].filter((x, i, arr) => x && arr.indexOf(x) === i && x !== name);
    const id = `n${(it.osm_type ?? '')[0] ?? ''}${it.osm_id ?? `${lat.toFixed(5)},${lon.toFixed(5)}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, detail: parts.join(' · '), lat, lon });
  }
  return out;
}

function nearSame(a: Place, b: Place): boolean {
  const dy = (a.lat - b.lat) * 111_320, dx = (a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy) < 25 && fold(a.name) === fold(b.name);
}

/** Junta listas sem repetir (mesmo nome a menos de 25 m conta como o mesmo lugar). */
export function mergePlaces(...lists: Place[][]): Place[] {
  const out: Place[] = [];
  for (const l of lists) for (const p of l) if (!out.some((o) => o.id === p.id || nearSame(o, p))) out.push(p);
  return out;
}

const hasNumber = (p: Place, n: string) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(p.name);

/** Resultados com o número pedido vêm primeiro. */
export function rankByNumber(list: Place[], number: string | null): Place[] {
  if (!number) return list;
  return [...list.filter((p) => hasNumber(p, number)), ...list.filter((p) => !hasNumber(p, number))];
}

/** Resultado da rua sem o número: avisa que o número não foi achado (a rota vai pro ponto da rua). */
export function noteMissingNumber(list: Place[], number: string): Place[] {
  return list.map((p) => (hasNumber(p, number) ? p : {
    ...p, detail: [`Nº ${number} não achei, ponto na rua`, p.detail].filter(Boolean).join(' · '),
  }));
}

// ---------- CEP ----------

export function cepOf(raw: string): string | null {
  const m = /^\s*(?:cep[:\s]*)?(\d{5})-?(\d{3})\s*$/i.exec(raw);
  return m ? m[1] + m[2] : null;
}
export const cepUrl = (cep: string) => `https://brasilapi.com.br/api/cep/v2/${cep}`;

/** Resposta da BrasilAPI: devolve o lugar (com ponto, se a API tiver) e o texto pra buscar a rua se não tiver. */
export function parseCep(body: unknown, cep: string): { place: Place | null; text: string | null } {
  const b = body as { street?: string; neighborhood?: string; city?: string; state?: string; location?: { coordinates?: { latitude?: string | number; longitude?: string | number } } } | null;
  if (!b || typeof b !== 'object' || (!b.street && !b.city)) return { place: null, text: null };
  const name = b.street || `CEP ${cep.slice(0, 5)}-${cep.slice(5)}`;
  const detail = [b.neighborhood, b.city].filter(Boolean).join(' · ');
  const lat = Number(b.location?.coordinates?.latitude), lon = Number(b.location?.coordinates?.longitude);
  const text = [b.street, b.neighborhood, b.city, b.state].filter(Boolean).join(', ');
  if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) return { place: { id: `cep${cep}`, name, detail, lat, lon }, text };
  return { place: null, text };
}

// ---------- categorias ("posto", "farmácia"...): o que tem perto de mim ----------

const CATEGORIES: { label: string; words: string[]; tags: string[] }[] = [
  { label: 'Posto de combustível', words: ['posto', 'postos', 'posto de gasolina', 'gasolina', 'combustivel', 'etanol', 'posto de combustivel'], tags: ['amenity=fuel'] },
  { label: 'Farmácia', words: ['farmacia', 'farmacias', 'drogaria', 'drogarias'], tags: ['amenity=pharmacy'] },
  { label: 'Hospital', words: ['hospital', 'hospitais', 'pronto socorro', 'pronto atendimento', 'ups', 'upa'], tags: ['amenity=hospital', 'healthcare=hospital'] },
  { label: 'Supermercado', words: ['mercado', 'mercados', 'supermercado', 'supermercados'], tags: ['shop=supermarket'] },
  { label: 'Padaria', words: ['padaria', 'padarias'], tags: ['shop=bakery'] },
  { label: 'Restaurante', words: ['restaurante', 'restaurantes'], tags: ['amenity=restaurant'] },
  { label: 'Lanchonete', words: ['lanchonete', 'lanchonetes', 'fast food'], tags: ['amenity=fast_food'] },
  { label: 'Café', words: ['cafe', 'cafeteria', 'cafes'], tags: ['amenity=cafe'] },
  { label: 'Estacionamento', words: ['estacionamento', 'estacionamentos', 'parking'], tags: ['amenity=parking'] },
  { label: 'Banco', words: ['banco', 'bancos'], tags: ['amenity=bank'] },
  { label: 'Caixa eletrônico', words: ['caixa eletronico', 'caixa 24 horas', 'atm'], tags: ['amenity=atm'] },
  { label: 'Oficina mecânica', words: ['oficina', 'oficinas', 'mecanico', 'mecanica', 'auto center', 'autocenter'], tags: ['shop=car_repair', 'amenity=car_repair'] },
  { label: 'Borracharia / pneus', words: ['borracharia', 'borracharias', 'pneus', 'pneu'], tags: ['shop=tyres'] },
  { label: 'Lava rápido', words: ['lava rapido', 'lava jato', 'lavajato', 'lava-jato'], tags: ['amenity=car_wash'] },
  { label: 'Auto peças', words: ['autopecas', 'auto pecas', 'loja de pecas'], tags: ['shop=car_parts'] },
  { label: 'Concessionária', words: ['concessionaria', 'concessionarias'], tags: ['shop=car'] },
  { label: 'Eletroposto', words: ['eletroposto', 'carregador', 'carregador eletrico', 'recarga'], tags: ['amenity=charging_station'] },
  { label: 'Hotel', words: ['hotel', 'hoteis', 'pousada'], tags: ['tourism=hotel', 'tourism=guest_house'] },
  { label: 'Shopping', words: ['shopping', 'shoppings'], tags: ['shop=mall'] },
  { label: 'Academia', words: ['academia', 'academias'], tags: ['leisure=fitness_centre'] },
  { label: 'Delegacia', words: ['delegacia', 'delegacias', 'policia'], tags: ['amenity=police'] },
  { label: 'Conveniência', words: ['conveniencia', 'loja de conveniencia'], tags: ['shop=convenience'] },
  { label: 'Pet shop', words: ['pet shop', 'petshop', 'veterinario'], tags: ['shop=pet', 'amenity=veterinary'] },
  { label: 'Escola', words: ['escola', 'escolas'], tags: ['amenity=school'] },
];

/** Busca só de categoria ("posto", "farmácia perto de mim")? Devolve o tipo; nome de lugar de verdade não cai aqui. */
export function categoryOf(raw: string): { label: string; tags: string[] } | null {
  const q = fold(raw).replace(/\b(perto de mim|perto|proximo|proxima|mais proximo|mais proxima|aqui|por aqui|na regiao|24 ?h(oras)?)\b/g, '').replace(/\s+/g, ' ').trim();
  const c = CATEGORIES.find((x) => x.words.includes(q));
  return c ? { label: c.label, tags: c.tags } : null;
}

export function overpassAroundQuery(tags: string[], lat: number, lon: number, radius: number): string {
  const around = `(around:${Math.round(radius)},${lat.toFixed(4)},${lon.toFixed(4)})`;
  const sel = tags.map((t) => { const [k, v] = t.split('='); return `nwr${around}["${k}"="${v}"];`; }).join('');
  return `[out:json][timeout:15];(${sel});out center 60;`;
}

function distM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dy = (a.lat - b.lat) * 111_320, dx = (a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}
export const distText = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${m < 10_000 ? (m / 1000).toFixed(1).replace('.', ',') : Math.round(m / 1000)} km`);

/** Lê o Overpass (nwr em volta): mais perto primeiro, com a distância no detalhe. */
export function parseAround(body: unknown, bias: { lat: number; lon: number }, label: string, max = 10): Place[] {
  const els = (body as { elements?: { type?: string; id?: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] } | null)?.elements;
  if (!Array.isArray(els)) return [];
  const out: (Place & { d: number })[] = [];
  const seen = new Set<string>();
  for (const e of els) {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const t = e.tags ?? {};
    const name = t.name || t.brand || t.operator || label;
    const id = `${(e.type ?? 'x')[0]}${e.id ?? `${lat.toFixed(5)},${lon.toFixed(5)}`}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const d = distM(bias, { lat, lon });
    const addr = t['addr:street'] ? `${t['addr:street']}${t['addr:housenumber'] ? ', ' + t['addr:housenumber'] : ''}` : '';
    out.push({ id, name, detail: [distText(d), name === label ? '' : label, addr].filter(Boolean).join(' · '), lat, lon, d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, max).map(({ d: _d, ...p }) => p);
}

export type GetJson = (url: string) => Promise<unknown | null>;

/**
 * Busca completa: Photon com a consulta expandida; se vier pouca coisa ou faltar o número pedido,
 * tenta sem o número e no Nominatim (que enxerga mais endereços do OpenStreetMap). Nunca devolve vazio à toa.
 */
export async function searchPlaces(raw: string, bias: { lat: number; lon: number } | null, getJson: GetJson): Promise<Place[]> {
  // CEP: a BrasilAPI diz o endereço (e às vezes o ponto); sem ponto, busca a rua da cidade
  const cep = cepOf(raw);
  if (cep) {
    const r = parseCep(await getJson(cepUrl(cep)), cep);
    if (r.place) return [r.place];
    if (r.text) return searchPlaces(r.text, bias, getJson);
    return [];
  }
  // "posto", "farmácia perto de mim": o que existe em volta (precisa saber onde a pessoa está)
  const cat = bias ? categoryOf(raw) : null;
  if (cat && bias) {
    let list: Place[] = [];
    for (const radius of [3000, 10_000, 30_000]) {
      for (const base of OVERPASS_URLS.slice(0, 2)) {
        const url = `${base}?data=${encodeURIComponent(overpassAroundQuery(cat.tags, bias.lat, bias.lon, radius))}`;
        const body = await getJson(url);
        if (body) { list = parseAround(body, bias, cat.label); break; }
      }
      if (list.length >= 5) break;
    }
    if (list.length) return list;
  }
  const { queries, number } = queryVariants(raw);
  if (!queries.length) return [];
  const photon = async (q: string) => parsePhoton(await getJson(photonUrl(q, bias)));
  let found = rankByNumber(await photon(queries[0]), number);
  const exact = number ? found.some((p) => hasNumber(p, number)) : found.length >= 3;
  if (exact && found.length >= 3) return found;

  // plano B 1: Nominatim com a consulta completa (acha endereço com número que o Photon não tem)
  const nomi = parseNominatim(await getJson(nominatimUrl(queries[0], bias)));
  found = rankByNumber(mergePlaces(found, nomi), number);
  if (number && found.some((p) => hasNumber(p, number))) return found.slice(0, 8);

  // plano B 2: consultas mais curtas (sem o número, sem bairro/cidade); sem o número, avisa que não achou
  for (const q of queries.slice(1)) {
    found = rankByNumber(mergePlaces(found, await photon(q)), number);
    if (number && found.some((p) => hasNumber(p, number))) return found.slice(0, 8);
    if (found.length >= 3) break;
  }
  if (!found.length) found = parseNominatim(await getJson(nominatimUrl(queries[queries.length - 1], bias)));
  return (number ? noteMissingNumber(found, number) : found).slice(0, 8);
}

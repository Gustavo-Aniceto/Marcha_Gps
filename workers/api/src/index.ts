// Serviço de rotas do Marcha GPS (Cloudflare Worker).
//   GET  /buscar?q=texto&lat=&lon=   -> { lugares: Place[] }   (precisa de login)
//   POST /rota { de: {lat, lon, heading?}, para: {lat, lon}, evitar?: [{lat, lon}] } -> Route   (precisa de login)
//   GET  /convite?codigo=XXXX-XXXX -> { status, kind, crew_name }   (sem login, limite por IP)
//   POST /carro/analisar { fotos: [dataURI] } -> CarGuess  (IA com visão monta o carrinho; precisa de login)
//   GET  /fipe/marcas | /fipe/modelos?marca= | /fipe/anos?marca=&modelo= | /fipe/valor?marca=&modelo=&ano=  (tabela FIPE, com cache; precisa de login)
//   POST /erro { message, stack?, screen?, version? }  (erro do app; sem login obrigatório, limite por IP)
//   GET  /convite/pagina/XXXX-XXXX -> HTML com a prévia do convite (a Vercel repassa /c/XXXX-XXXX pra cá; sem login)
//   GET  /push/chave -> { chave }  (chave pública VAPID pro app se inscrever nas notificações; sem login)
// A cada minuto: manda pro celular (Web Push) as notificações novas (src/webpush.ts).
// Agendado: importa lombadas e radares do OpenStreetMap, uma faixa por vez, e os radares oficiais
// (CET, DER, ANTT; src/radares.ts) uma vez por semana; checa a saúde dos serviços (src/saude.ts).
import { AuthError, authSources, issuerList, verifyFromSources, type Jwk } from '../../fotos/src/jwt';
import { preflight, withCors } from '../../fotos/src/cors';
import { normalizeQuery, photonUrl, searchPlaces } from './geocode';
import { RouteError, cleanAvoid, parseValhalla, validPoint, valhallaBody, VALHALLA_URL } from './route';
import { FailureGate, RateLimiter } from './limits';
import { OVERPASS_URLS, TILES, cellTile, neonSqlUrl, overpassQuery, type Tile } from './obstacles';
import { VISION_MODEL, parseGuess, validPhotos, visionRequest } from './carro';
import { fipeTarget, parseFipe } from './fipe';
import { OFFICIAL_SOURCES, OFFICIAL_URLS, anttLatestCsv, decodeText, type OfficialSource } from './radares';
import { cleanError, healthChecks, slowLimitMs, type Check } from './saude';
import { allowedEndpoint, pushPayload, pushRequest, vapidPublicKey, type VapidJwk } from './webpush';
import { invitePage, normalizeCode, type InvitePreview } from './convitepage';
import { authKind, authTarget, clientIp, emailFromBody, proxyHeaders } from './authproxy';

interface Env {
  AUTH_URLS?: string; // endereços de login aceitos (Neon Auth), separados por vírgula
  CLERK_ISSUER?: string; // antigo (Clerk); vale enquanto AUTH_URLS não existir
  IMPORT_DATABASE_URL?: string; // usuário "importador" do Neon (só pode chamar import_osm_obstacles)
  AI?: { run(model: string, input: unknown): Promise<unknown> }; // Workers AI (montar carro pela foto)
  VAPID_PRIVATE_JWK?: string; // segredo: JWK P-256 (x, y, d) das notificações push
}

const PUSH_SUBJECT = 'https://marchagps.com.br';
function vapid(env: Env): VapidJwk | null {
  try { return env.VAPID_PRIVATE_JWK ? (JSON.parse(env.VAPID_PRIVATE_JWK) as VapidJwk) : null; } catch { return null; }
}

const UA = 'MarchaGPS/0.1 (+https://marchagps.com.br)';

// Nominatim público pede no máximo 1 pedido por segundo: o Worker enfileira (só vale dentro do mesmo servidor).
let nominatimAt = 0;
async function nominatimTurn(): Promise<void> {
  const wait = Math.max(0, nominatimAt + 1100 - Date.now());
  nominatimAt = Date.now() + wait;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}
const searchLimit = new RateLimiter(30, 60_000);
const routeLimit = new RateLimiter(20, 60_000);
const inviteLimit = new RateLimiter(10, 60_000); // por IP: conferir convite não precisa de login
// IA de visão: poucas por pessoa (cota grátis de 10 mil "neurônios" por dia na conta)
const carMinute = new RateLimiter(4, 60_000);
const carDay = new RateLimiter(20, 24 * 60 * 60_000);
const fipeLimit = new RateLimiter(60, 60_000);
const errorLimit = new RateLimiter(20, 60_000); // erros do app, por IP (não precisa de login)
const pageLimit = new RateLimiter(30, 60_000); // página do convite, por IP
const previewCache = new Map<string, { preview: InvitePreview | null; at: number }>(); // prévia do convite, 30 s
// Login: e-mails de código não podem virar spam (custo + reputação do domínio) e código não pode ser chutado
const authSendIp = new RateLimiter(10, 10 * 60_000); // códigos pedidos por IP
const authSendEmail = new RateLimiter(3, 10 * 60_000); // códigos pedidos pra um mesmo e-mail
const authAnyIp = new RateLimiter(60, 60_000); // qualquer POST de login por IP
const authFailIp = new FailureGate(15, 10 * 60_000, 15 * 60_000); // erros de código/senha por IP
const authFailEmail = new FailureGate(8, 10 * 60_000, 15 * 60_000); // erros pra um mesmo e-mail

// chaves públicas de cada login aceito, guardadas por 10 min
const jwksCache = new Map<string, { keys: Jwk[]; at: number }>();
async function getJwks(jwksUrl: string): Promise<Jwk[]> {
  const hit = jwksCache.get(jwksUrl);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.keys;
  const res = await fetch(jwksUrl);
  if (!res.ok) throw new Error('jwks_indisponivel');
  const body = (await res.json()) as { keys: Jwk[] };
  jwksCache.set(jwksUrl, { keys: body.keys, at: Date.now() });
  return body.keys;
}
const authRaw = (env: { AUTH_URLS?: string; CLERK_ISSUER?: string }) => env.AUTH_URLS ?? env.CLERK_ISSUER ?? '';

async function authProxy(req: Request, env: Env): Promise<Response> {
  const target = authTarget(authRaw(env));
  if (!target) return json({ error: 'servico_nao_configurado' }, 503);
  const url = new URL(req.url);
  const rest = url.pathname.slice('/auth'.length);
  if (!/^\/[A-Za-z0-9._~\/-]*$/.test(rest) || rest.includes('..')) return json({ error: 'caminho_invalido' }, 400);
  const kind = authKind(req.method, rest);
  const bodyBuf = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();
  if (bodyBuf && bodyBuf.byteLength > 16_384) return json({ error: 'pedido_grande' }, 413);
  const ip = clientIp(req.headers);
  const email = bodyBuf ? emailFromBody(new TextDecoder().decode(bodyBuf)) : null;
  if (kind !== 'other') {
    const wait = Math.max(authFailIp.blockedFor(ip), email ? authFailEmail.blockedFor(email) : 0);
    if (wait > 0) return json({ error: 'muitas_tentativas', retry_after: wait }, 429, { 'retry-after': String(wait), 'cache-control': 'no-store' });
    const slow = !authAnyIp.allow(ip) || (kind === 'send' && (!authSendIp.allow(ip) || (email !== null && !authSendEmail.allow(email))));
    if (slow) return json({ error: 'muitas_tentativas', retry_after: 60 }, 429, { 'retry-after': '60', 'cache-control': 'no-store' });
  }
  const res = await fetch(target + rest + url.search, {
    method: req.method,
    headers: proxyHeaders(req.headers),
    body: bodyBuf,
    redirect: 'manual',
  });
  if (kind === 'verify') {
    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      authFailIp.fail(ip);
      if (email) authFailEmail.fail(email);
    } else if (res.ok) {
      authFailIp.reset(ip);
      if (email) authFailEmail.reset(email);
    }
  }
  const headers = new Headers(res.headers);
  headers.set('cache-control', 'no-store');
  return new Response(res.body, { status: res.status, headers });
}

const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...extra } });

async function userFrom(req: Request, env: Env): Promise<string> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const claims = await verifyFromSources(token, authSources(authRaw(env)), getJwks);
  return claims.sub;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // login (Neon Auth) passando pelo endereço do app: a Vercel manda /api/auth/* pra cá
    if (new URL(req.url).pathname.startsWith('/auth/')) return authProxy(req, env);
    if (req.method === 'OPTIONS') return preflight();
    return withCors(await handle(req, env, ctx));
  },

  // De hora em hora: importa o primeiro quadrado que está vencida (6 dias). Se o Overpass falhar,
  // tenta de novo na hora seguinte. Quase sempre não há nada a fazer e só consulta o banco.
  // A cada minuto só manda as notificações push; o resto roda uma vez por hora (minuto 7).
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(sendPushes(env));
    if (event.cron === '* * * * *') {
      // a cada 10 min, um quadrado marcado pela galera (o app vale em todas as regiões)
      if (new Date(event.scheduledTime).getUTCMinutes() % 10 === 3) ctx.waitUntil(importWantedCells(env, 1));
      return;
    }
    ctx.waitUntil(importNextTile(env).then(() => importWantedCells(env, 2)));
    ctx.waitUntil(importOfficialRadars(env));
    ctx.waitUntil(checkHealth(env));
    // avisos de troca (Cuidados do carro) por tempo: o push do minuto seguinte entrega
    ctx.waitUntil(sql(env, 'select public.check_all_maintenance()').catch(() => undefined));
  },
};

async function handle(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);

  // Convite antes do login (única rota sem login). Responde só se o código vale, e pra qual equipe.
  if (req.method === 'GET' && url.pathname === '/convite') {
    const ip = req.headers.get('cf-connecting-ip') ?? 'sem-ip';
    if (!inviteLimit.allow(ip)) return json({ error: 'muitas_tentativas' }, 429);
    const code = (url.searchParams.get('codigo') ?? '').toUpperCase().trim();
    if (!/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(code)) return json({ status: 'nao_existe', kind: null, crew_name: null });
    if (!env.IMPORT_DATABASE_URL) return json({ error: 'servico_nao_configurado' }, 503);
    try {
      const [row] = await sql(env, 'select status, kind, crew_name from public.check_invite($1)', [code]);
      return json(row ?? { status: 'nao_existe', kind: null, crew_name: null });
    } catch {
      return json({ error: 'convite_indisponivel' }, 502);
    }
  }

  // Página do link de convite (prévia pro WhatsApp e já abre o app com o código)
  if (req.method === 'GET' && url.pathname.startsWith('/convite/pagina/')) {
    const ip = req.headers.get('cf-connecting-ip') ?? 'sem-ip';
    const code = normalizeCode(url.pathname.slice('/convite/pagina/'.length));
    let preview: InvitePreview | null = null;
    // o mesmo código é aberto muitas vezes (cada prévia do WhatsApp): guarda 30 s pra não ir ao banco toda vez
    const hit = code ? previewCache.get(code) : undefined;
    if (hit && Date.now() - hit.at < 30_000) {
      preview = hit.preview;
    } else if (code && env.IMPORT_DATABASE_URL && pageLimit.allow(ip)) {
      try {
        const [row] = (await sql(env, 'select status, kind, inviter, inviter_name, crew_name from public.invite_preview($1)', [code])) as InvitePreview[];
        preview = row ?? null;
        if (previewCache.size > 500) previewCache.clear();
        previewCache.set(code, { preview, at: Date.now() });
      } catch { /* mostra a página genérica */ }
    }
    return new Response(invitePage(code, preview), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' },
    });
  }

  // Chave pública das notificações (não é segredo)
  if (req.method === 'GET' && url.pathname === '/push/chave') {
    const jwk = vapid(env);
    if (!jwk) return json({ error: 'push_nao_configurado' }, 503);
    return json({ chave: vapidPublicKey(jwk) }, 200, { 'cache-control': 'public, max-age=3600' });
  }

  // Erro que aconteceu no app (com ou sem login). Vai pro banco; o Adm Master vê em Moderação > Saúde.
  if (req.method === 'POST' && url.pathname === '/erro') {
    const ip = req.headers.get('cf-connecting-ip') ?? 'sem-ip';
    if (!errorLimit.allow(ip)) return new Response(null, { status: 204 });
    const raw = await req.text().catch(() => '');
    if (raw.length > 12_000 || !env.IMPORT_DATABASE_URL) return new Response(null, { status: 204 });
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { /* ignora */ }
    const e = cleanError(body);
    if (!e) return new Response(null, { status: 204 });
    let who: string | null = null;
    if (authRaw(env) && req.headers.get('authorization')) who = await userFrom(req, env).catch(() => null);
    ctx.waitUntil(sql(env, 'select public.log_app_error($1, $2, $3, $4, $5, $6)',
      [e.message, e.stack, e.screen, (req.headers.get('user-agent') ?? '').slice(0, 300), e.version, who])
      .catch((err) => console.log('erro do app não gravou:', (err as Error).message)));
    return new Response(null, { status: 204 });
  }

  if (!authRaw(env)) return json({ error: 'servico_nao_configurado' }, 503);

  let user: string;
  try {
    user = await userFrom(req, env);
  } catch (e) {
    return json({ error: e instanceof AuthError ? e.message : 'nao_autenticado' }, 401);
  }

  if (req.method === 'GET' && url.pathname === '/buscar') {
    const q = normalizeQuery(url.searchParams.get('q') ?? '');
    if (q.length < 3) return json({ lugares: [] });
    if (!searchLimit.allow(user)) return json({ error: 'muitas_buscas' }, 429);
    const lat = Number(url.searchParams.get('lat')), lon = Number(url.searchParams.get('lon'));
    const bias = Number.isFinite(lat) && Number.isFinite(lon) && url.searchParams.has('lat') ? { lat, lon } : null;

    // cada pedido aos servidores públicos (Photon e, se faltar resultado, Nominatim) fica 1 dia no cache
    let photonFailed = false;
    const getJson = async (target: string): Promise<unknown | null> => {
      const cache = caches.default;
      const key = new Request(target, { method: 'GET' });
      const hit = await cache.match(key);
      if (hit) return hit.json();
      if (target.startsWith('https://nominatim.')) await nominatimTurn(); // uso justo: 1 pedido por segundo
      try {
        const res = await fetch(target, { headers: { 'user-agent': UA, accept: 'application/json' } });
        if (!res.ok) { if (target.includes('photon')) photonFailed = true; return null; }
        const body = await res.json();
        ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), {
          headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' },
        })));
        return body;
      } catch { if (target.includes('photon')) photonFailed = true; return null; }
    };
    const lugares = await searchPlaces(q, bias, getJson);
    if (!lugares.length && photonFailed) return json({ error: 'busca_indisponivel' }, 502);
    return json({ lugares });
  }

  if (req.method === 'POST' && url.pathname === '/rota') {
    if (!routeLimit.allow(user)) return json({ error: 'muitas_rotas' }, 429);
    let input: { de?: unknown; para?: unknown; evitar?: unknown };
    try { input = await req.json(); } catch { return json({ error: 'pedido_invalido' }, 400); }
    if (!validPoint(input.de) || !validPoint(input.para)) return json({ error: 'pedido_invalido' }, 400);
    const res = await fetch(VALHALLA_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': UA },
      body: JSON.stringify(valhallaBody(input.de as never, input.para, cleanAvoid(input.evitar, input.de, input.para))),
    });
    if (res.status === 429) return json({ error: 'servidor_ocupado' }, 503);
    let body: unknown;
    try { body = await res.json(); } catch { return json({ error: 'rota_indisponivel' }, 502); }
    try {
      return json(parseValhalla(body));
    } catch (e) {
      const code = e instanceof RouteError ? e.message : 'rota_indisponivel';
      return json({ error: code }, code === 'rota_indisponivel' ? 502 : 422);
    }
  }

  if (req.method === 'POST' && url.pathname === '/carro/analisar') {
    if (!env.AI) return json({ error: 'servico_nao_configurado' }, 503);
    if (!carMinute.allow(user) || !carDay.allow(user)) return json({ error: 'muitas_analises' }, 429);
    let input: unknown;
    try { input = await req.json(); } catch { return json({ error: 'pedido_invalido' }, 400); }
    const photos = validPhotos(input);
    if (!photos) return json({ error: 'fotos_invalidas' }, 400);
    try {
      const guess = parseGuess(await env.AI.run(VISION_MODEL, visionRequest(photos)));
      if (!guess) return json({ error: 'nao_reconheci' }, 422);
      if (!guess.e_carro) return json({ error: 'nao_e_carro' }, 422);
      return json(guess);
    } catch (e) {
      console.log('ia carro', String(e).slice(0, 300));
      return json({ error: 'ia_indisponivel' }, 502);
    }
  }

  if (req.method === 'GET' && url.pathname.startsWith('/fipe/')) {
    const target = fipeTarget(url.pathname, url.searchParams);
    if (!target) return json({ error: 'pedido_invalido' }, 400);
    if (!fipeLimit.allow(user)) return json({ error: 'muitas_buscas' }, 429);
    // a API pública aceita poucos pedidos por dia: quase tudo sai do cache
    const cache = caches.default;
    const key = new Request(target.url, { method: 'GET' });
    const hit = await cache.match(key);
    if (hit) return json(parseFipe(url.pathname, await hit.json()));
    const res = await fetch(target.url, { headers: { 'user-agent': UA, accept: 'application/json' } });
    if (res.status === 429) return json({ error: 'fipe_ocupada' }, 503);
    if (!res.ok) return json({ error: 'fipe_indisponivel' }, 502);
    const body = await res.json();
    const parsed = parseFipe(url.pathname, body);
    if (!parsed) return json({ error: 'fipe_indisponivel' }, 502);
    ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), {
      headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${target.ttl}` },
    })));
    return json(parsed);
  }

  return json({ error: 'nao_encontrado' }, 404);
}

async function sql(env: Env, query: string, params: unknown[]): Promise<unknown[]> {
  const res = await fetch(neonSqlUrl(env.IMPORT_DATABASE_URL!), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Neon-Connection-String': env.IMPORT_DATABASE_URL! },
    body: JSON.stringify({ query, params }),
  });
  const body = (await res.json().catch(() => ({}))) as { rows?: unknown[]; message?: string };
  if (!res.ok) throw new Error(`banco ${res.status} ${body.message ?? ''}`);
  return body.rows ?? [];
}

async function importNextTile(env: Env): Promise<void> {
  if (!env.IMPORT_DATABASE_URL) return;
  for (const tile of TILES) {
    const [row] = (await sql(env, 'select public.osm_import_due($1) as due', [tile.id])) as { due: boolean }[];
    if (row?.due) { await importTile(tile, env); return; }
  }
}

// Quadrados que o app marcou (posição e rotas da galera, em qualquer lugar): até N por vez, os nunca importados primeiro.
async function importWantedCells(env: Env, n: number): Promise<void> {
  if (!env.IMPORT_DATABASE_URL) return;
  const rows = (await sql(env, 'select public.osm_cells_due($1) as tile', [n])) as { tile: string }[];
  for (const { tile: id } of rows) {
    const tile = cellTile(id);
    if (!tile) continue;
    const [row] = (await sql(env, 'select public.osm_import_due($1) as due', [id])) as { due: boolean }[];
    if (row?.due) await importTile(tile, env);
  }
}

// Radares oficiais (CET, DER, ANTT): cada fonte de 6 em 6 dias (mesmo controle das faixas). O banco faz a leitura.
async function importOfficialRadars(env: Env): Promise<void> {
  if (!env.IMPORT_DATABASE_URL) return;
  for (const src of OFFICIAL_SOURCES) {
    const [row] = (await sql(env, 'select public.osm_import_due($1) as due', [`oficial_${src}`])) as { due: boolean }[];
    if (!row?.due) continue;
    try {
      const text = await downloadOfficial(src);
      const [res] = await sql(env, 'select public.import_official_radars($1, $2) as r', [src, text]);
      console.log(`radares ${src}: ${JSON.stringify(res)}`);
    } catch (e) {
      console.log(`radares ${src}: ${(e as Error).message}`.slice(0, 300));
    }
  }
}

async function downloadOfficial(src: OfficialSource): Promise<string> {
  let url = OFFICIAL_URLS[src];
  if (src === 'antt') {
    const pkg = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
    const latest = anttLatestCsv(await pkg.json().catch(() => null));
    if (!latest) throw new Error('antt sem csv');
    url = latest;
  }
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`download ${res.status}`);
  return decodeText(await res.arrayBuffer());
}

async function importTile(tile: Tile, env: Env): Promise<void> {
  let csv: string | null = null;
  for (const server of OVERPASS_URLS) {
    try {
      const res = await fetch(server, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA },
        body: new URLSearchParams({ data: overpassQuery(tile) }),
      });
      const text = await res.text();
      // o Overpass às vezes responde 200 com erro no texto; CSV bom começa com node/way
      if (res.ok && (text === '' || /^(node|way)\t/.test(text))) { csv = text; break; }
      console.log(`overpass ${tile.id} ${server}: ${res.status} ${text.slice(0, 120)}`);
    } catch (e) {
      console.log(`overpass ${tile.id} ${server}: ${(e as Error).message}`);
    }
  }
  if (csv == null) return;
  const rows = await sql(env, 'select public.import_osm_obstacles($1, $2) as novos', [tile.id, csv]);
  console.log(`import ${tile.id}: ${csv.length} bytes, ${JSON.stringify(rows)}`);
}

// Uma medida: respondeu como esperado e em quantos ms.
async function probeOnce(c: Check): Promise<{ ok: boolean; detail: string | null; ms: number }> {
  const t0 = Date.now();
  let ok = false, detail: string | null = null;
  try {
    const res = await fetch(c.url, { method: c.method ?? 'GET', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10_000) });
    ok = c.ok(res.status);
    if (!ok) detail = `HTTP ${res.status}`;
    await res.body?.cancel();
  } catch (e) {
    detail = (e as Error).name === 'TimeoutError' ? 'não respondeu em 10 s' : (e as Error).message.slice(0, 200);
  }
  return { ok, detail, ms: Date.now() - t0 };
}

// De hora em hora: cada serviço que o app usa respondeu (e rápido)? Grava no banco; o banco avisa o master quando muda.
// Resposta acima do limite (1 s nos nossos) conta como "lento"; confirma com uma segunda medida pra não acusar à toa.
async function checkHealth(env: Env): Promise<void> {
  if (!env.IMPORT_DATABASE_URL) return;
  const checks = healthChecks(authSources(authRaw(env)), photonUrl('Avenida Paulista', null, 1));
  await Promise.all(checks.map(async (c) => {
    let r = await probeOnce(c);
    const limit = slowLimitMs(c.service);
    if (r.ok && r.ms > limit) {
      const again = await probeOnce(c);
      if (again.ok && again.ms < r.ms) r = again;
      if (r.ms > limit) r = { ok: false, detail: `lento: ${r.ms} ms (limite ${limit} ms)`, ms: r.ms };
    }
    try {
      await sql(env, 'select public.record_health($1, $2, $3, $4)', [c.service, r.ok, r.detail, r.ms]);
    } catch (e) {
      console.log(`saude ${c.service}: ${(e as Error).message}`.slice(0, 300));
    }
  }));
  // algo estranho no uso (pico de contas novas, denúncias, erros)? o banco avisa o master
  try {
    await sql(env, 'select public.check_anomalies()', []);
  } catch (e) {
    console.log(`anomalias: ${(e as Error).message}`.slice(0, 300));
  }
}

// Notificações novas -> celular (Web Push). O banco marca o que já foi; aparelho que saiu é apagado.
async function sendPushes(env: Env): Promise<void> {
  const jwk = vapid(env);
  if (!env.IMPORT_DATABASE_URL || !jwk) return;
  let rows: { sub_id: string; endpoint: string; p256dh: string; auth: string; title: string; body: string | null; link: string | null }[];
  try {
    rows = (await sql(env, 'select * from public.take_push_batch($1)', [40])) as typeof rows;
  } catch (e) {
    console.log('push: lote falhou', (e as Error).message);
    return;
  }
  await Promise.all(rows.map(async (r) => {
    if (!allowedEndpoint(r.endpoint)) { await sql(env, 'select public.push_result($1, false, true)', [r.sub_id]).catch(() => {}); return; }
    let ok = false, gone = false;
    try {
      const res = await fetch(await pushRequest(r, pushPayload(r), jwk, PUSH_SUBJECT));
      ok = res.ok; gone = res.status === 404 || res.status === 410;
      if (!ok && !gone) console.log('push', res.status, (await res.text().catch(() => '')).slice(0, 200));
    } catch (e) {
      console.log('push: erro', (e as Error).message);
    }
    await sql(env, 'select public.push_result($1, $2, $3)', [r.sub_id, ok, gone]).catch(() => {});
  }));
}

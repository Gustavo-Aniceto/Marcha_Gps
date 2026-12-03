// O login do Neon Auth guarda a sessão num cookie. Se o app falasse direto com o endereço do Neon,
// o Safari (iPhone) bloquearia esse cookie (é de outro site). Por isso o app fala com
// marchagps.com.br/api/auth/* (mesmo site), a Vercel repassa pra cá e daqui vai pro Neon.
// O Neon recusa x-forwarded-host (INVALID_HOSTNAME): só passam os cabeçalhos do navegador.
const PROXY_KEEP = ['accept', 'accept-language', 'content-type', 'cookie', 'origin', 'referer', 'user-agent'];
export function authTarget(raw: string): string | null {
  return raw.split(',').map((x) => x.trim().replace(/\/+$/, '')).find((u) => /\.neonauth\./.test(u)) ?? null;
}
export function proxyHeaders(src: Headers): Headers {
  const out = new Headers();
  for (const k of PROXY_KEEP) { const v = src.get(k); if (v) out.set(k, v); }
  return out;
}

/** O que o pedido de login quer fazer: mandar código por e-mail, conferir código/senha, ou outra coisa (sessão, Google). */
export function authKind(method: string, rest: string): 'send' | 'verify' | 'other' {
  if (method !== 'POST') return 'other';
  const p = rest.toLowerCase();
  if (p.includes('send-verification-otp') || p.includes('forget-password') || p.includes('send-verification-email')) return 'send';
  if (p.includes('/sign-in/') || p.includes('/verify') || p.includes('/email-otp/') || p.includes('/sign-up/')) return 'verify';
  return 'other';
}

/** IP de quem pediu. Passando pela Vercel, o cf-connecting-ip é o da Vercel (igual pra todo mundo), então vale o x-forwarded-for. */
export function clientIp(h: Headers): string {
  const xff = (h.get('x-forwarded-for') ?? '').split(',')[0].trim();
  return xff || h.get('cf-connecting-ip') || 'sem-ip';
}

/** E-mail do corpo do pedido (minúsculo), ou null. */
export function emailFromBody(text: string): string | null {
  try {
    const e = (JSON.parse(text) as { email?: unknown }).email;
    if (typeof e !== 'string') return null;
    const v = e.trim().toLowerCase();
    return v.length > 0 && v.length <= 254 ? v : null;
  } catch {
    return null;
  }
}

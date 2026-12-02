// Regras e textos da tela de entrar (lógica pura, testada em __tests__/loginForm.test.ts).

/** Problema no e-mail digitado (null = ok). Mensagem curta, dizendo o que falta. */
export function emailProblem(raw: string): string | null {
  const e = raw.trim();
  if (!e) return 'Digite seu e-mail.';
  if (/\s/.test(e)) return 'E-mail não tem espaço.';
  const at = e.split('@').length - 1;
  if (at === 0) return 'Falta o @ no e-mail.';
  if (at > 1) return 'O e-mail só tem um @.';
  const [user, domain] = e.split('@');
  if (!user) return 'Falta o começo do e-mail (antes do @).';
  if (!domain) return 'Falta o final do e-mail (ex.: gmail.com).';
  if (!/^[^.].*\.[a-z]{2,}$/i.test(domain) || domain.includes('..')) return 'Confere o final do e-mail (ex.: gmail.com).';
  return null;
}

// erros de digitação comuns nos e-mails daqui
const DOMAIN_FIX: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.com.br': 'gmail.com', 'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmail.comm': 'gmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'hotmai.com': 'hotmail.com', 'homail.com': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.co': 'outlook.com',
  'yahoo.con': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.com.b': 'yahoo.com.br',
  'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com', 'icoud.com': 'icloud.com',
};

/** "Você quis dizer ...@gmail.com?" — só quando o final parece um erro de digitação conhecido. */
export function suggestEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  const i = e.lastIndexOf('@');
  if (i < 1) return null;
  const fix = DOMAIN_FIX[e.slice(i + 1)];
  return fix ? `${e.slice(0, i)}@${fix}` : null;
}

/** Só os 6 números do código (aceita colar "Seu código: 123 456"). */
export function cleanOtp(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

/** Segundos que faltam pra poder pedir outro código. */
export const RESEND_SECONDS = 45;
export function resendWait(sentAt: number | null, now: number): number {
  if (!sentAt) return 0;
  return Math.max(0, Math.ceil(RESEND_SECONDS - (now - sentAt) / 1000));
}

/** g•••o@gmail.com — mostra o suficiente pra pessoa reconhecer, sem expor o e-mail inteiro na tela. */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [u, d] = email.split('@');
  if (!d) return email;
  if (u.length <= 2) return `${u[0] ?? ''}•@${d}`;
  return `${u[0]}${'•'.repeat(Math.min(4, u.length - 2))}${u[u.length - 1]}@${d}`;
}

export type LoginMethod = 'google' | 'email';
export interface LastLogin { method: LoginMethod; email: string | null; at: number }

/** "há 2 dias" etc. */
export function sinceText(at: number, now: number): string {
  const min = Math.floor((now - at) / 60000);
  if (min < 2) return 'agora há pouco';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  const m = Math.floor(d / 30);
  return m <= 1 ? 'há 1 mês' : `há ${m} meses`;
}

export function methodName(m: LoginMethod): string {
  return m === 'google' ? 'Google' : 'Código no e-mail';
}

/** Lê o que ficou guardado no aparelho (pode estar velho ou estragado). */
export function parseLastLogin(raw: string | null): LastLogin | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<LastLogin>;
    if (v.method !== 'google' && v.method !== 'email') return null;
    if (typeof v.at !== 'number' || !Number.isFinite(v.at)) return null;
    return { method: v.method, email: typeof v.email === 'string' && v.email.includes('@') ? v.email : null, at: v.at };
  } catch { return null; }
}

/** Nome de usuário enquanto digita: minúsculo, sem acento, espaço vira ponto, só a-z 0-9 . _ (até 24). */
export function cleanUsername(raw: string): string {
  return raw.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\s+/g, '.').replace(/[^a-z0-9._]/g, '').slice(0, 24);
}

/** Mesmo check do banco (profiles.username ~ '^[a-z0-9._]{3,24}$'). */
export function usernameProblem(u: string): string | null {
  if (u.length === 0) return 'Escolha seu nome de usuário.';
  if (u.length < 3) return 'Mínimo de 3 caracteres.';
  if (!/^[a-z0-9._]{3,24}$/.test(u)) return 'Só letras minúsculas, números, ponto ou _.';
  return null;
}

/**
 * Volta do Google com erro (o Neon Auth manda ?error=... na volta) ou sem conseguir entrar.
 * Devolve a mensagem pra mostrar na tela de entrar.
 */
export function googleReturnText(params: { error?: string | null; failedExchange?: boolean }): string | null {
  const e = (params.error ?? '').toLowerCase();
  if (e) {
    if (e.includes('access_denied') || e.includes('cancel')) return 'Você cancelou o login com o Google. Tenta de novo ou entra com o código no e-mail.';
    if (e.includes('state') || e.includes('restart')) return 'O login com o Google expirou no meio. Toca de novo em "Continuar com Google".';
    return 'O Google não conseguiu terminar o login. Tenta de novo ou entra com o código no e-mail.';
  }
  if (params.failedExchange) return 'O login com o Google não terminou. Se abriu em outro navegador, volta pro app e tenta de novo, ou entra com o código no e-mail.';
  return null;
}

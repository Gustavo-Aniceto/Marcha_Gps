/**
 * Link de dentro do app (notificação, moderação): só aceita caminho do próprio site.
 * Recusa "//site.com", "/\site.com", "https://...", "javascript:" e caracteres de controle,
 * pra um link vindo de fora nunca mandar a pessoa pra outro endereço.
 */
export function safeInternalLink(link: unknown): string | null {
  if (typeof link !== 'string') return null;
  const s = link.trim();
  if (s.length === 0 || s.length > 300) return null;
  if (!s.startsWith('/')) return null;
  if (s.startsWith('//') || s.startsWith('/\\')) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(s)) return null;
  return s;
}

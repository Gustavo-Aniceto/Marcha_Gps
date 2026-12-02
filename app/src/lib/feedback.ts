// Sugestões e dúvidas: tipos, limites e regras do formulário (iguais ao check do banco: 5 a 1000 letras, 5 por dia).
export type FeedbackKind = 'sugestao' | 'duvida' | 'problema' | 'elogio';
export type FeedbackStatus = 'novo' | 'visto' | 'respondido' | 'arquivado';

export const FEEDBACK_MIN = 5;
export const FEEDBACK_MAX = 1000;
export const FEEDBACK_REPLY_MAX = 1000;
export const FEEDBACK_PER_DAY = 5;

export const FEEDBACK_KINDS: { value: FeedbackKind; label: string; hint: string }[] = [
  { value: 'sugestao', label: 'Sugestão', hint: 'Uma ideia pra melhorar o app' },
  { value: 'duvida', label: 'Dúvida', hint: 'Não entendi como funciona' },
  { value: 'problema', label: 'Problema', hint: 'Algo travou ou não funcionou' },
  { value: 'elogio', label: 'Elogio', hint: 'Gostei de alguma coisa' },
];

export function kindLabel(k: string): string {
  return FEEDBACK_KINDS.find((x) => x.value === k)?.label ?? k;
}

/** Texto do jeito que o banco vai guardar (sem espaço sobrando nas pontas). */
export function cleanFeedback(text: string): string {
  return text.trim();
}

/** Por que ainda não dá pra enviar (null = pode enviar). */
export function feedbackProblem(text: string): string | null {
  const n = cleanFeedback(text).length;
  if (n === 0) return 'Escreve a sua mensagem.';
  if (n < FEEDBACK_MIN) return `Escreve um pouco mais (mínimo ${FEEDBACK_MIN} letras).`;
  if (n > FEEDBACK_MAX) return `Passou de ${FEEDBACK_MAX} letras. Encurta um pouco.`;
  return null;
}

export function statusLabel(s: FeedbackStatus): string {
  return s === 'respondido' ? 'Respondida' : s === 'arquivado' ? 'Arquivada' : s === 'visto' ? 'Vista' : 'Enviada';
}

export interface MyFeedback {
  id: string; kind: FeedbackKind; body: string; status: FeedbackStatus;
  reply: string | null; replied_at: string | null; created_at: string;
}
export interface MasterFeedback extends MyFeedback { username: string; display_name: string | null }

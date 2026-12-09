// Regras puras do botão: estados, trava de toque duplo, textos do leitor de tela e tempos.
// Sem react-native aqui (os testes leem no Node). A parte visual fica em components/ui.tsx.

export type Phase = 'idle' | 'loading' | 'success' | 'error';

export const PRESS_SCALE = 0.97;      // encolhe 3% enquanto aperta
export const PRESS_IN_MS = 90;
export const PRESS_OUT_MS = 180;
export const SUCCESS_HOLD_MS = 1200;  // o check fica um pouco e volta
export const ERROR_HOLD_MS = 1400;
export const DOUBLE_TAP_LOCK_MS = 350; // ação síncrona: ignora o segundo toque colado

/** Tremida do erro (deslocamento em px, cada passo dura SHAKE_STEP_MS). Termina em 0. */
export const SHAKE_STEPS = [-8, 8, -6, 6, -3, 3, 0] as const;
export const SHAKE_STEP_MS = 45;

export function isThenable(v: unknown): v is PromiseLike<unknown> {
  return !!v && (typeof v === 'object' || typeof v === 'function') && typeof (v as { then?: unknown }).then === 'function';
}

export type PressResult = 'skipped' | 'sync' | 'ok' | 'error';

/**
 * Trava de toque duplo. Quem aperta duas vezes rápido só dispara uma ação:
 * - ação assíncrona: trava até terminar;
 * - ação síncrona: trava por DOUBLE_TAP_LOCK_MS.
 * A checagem é síncrona (não espera o React redesenhar), por isso pega o segundo toque colado.
 */
export function createPressGuard(now: () => number = Date.now, lockMs: number = DOUBLE_TAP_LOCK_MS) {
  let busy = false;
  let until = 0;
  return {
    get busy() { return busy; },
    async run(fn: () => unknown, onPhase?: (p: Phase) => void): Promise<PressResult> {
      if (busy || now() < until) return 'skipped';
      let out: unknown;
      try {
        out = fn();
      } catch (e) {
        until = now() + lockMs;
        onPhase?.('error');
        throw e;
      }
      if (!isThenable(out)) { until = now() + lockMs; return 'sync'; }
      busy = true;
      onPhase?.('loading');
      try {
        await out;
        onPhase?.('success');
        return 'ok';
      } catch {
        onPhase?.('error');
        return 'error';
      } finally {
        busy = false;
        until = now() + 120; // folga curta depois de terminar
      }
    },
  };
}

export interface A11yInput {
  title: string;
  phase: Phase;
  disabled?: boolean;
  /** por que está cinza (aparece escrito e é lido em voz alta) */
  disabledReason?: string;
  successLabel?: string;
  errorLabel?: string;
  /** envio em andamento, 0 a 100 */
  progress?: number;
}

/** O que o leitor de tela fala em cada estado. */
export function buttonA11y(i: A11yInput): { label: string; disabled: boolean; busy: boolean } {
  const reason = i.disabledReason?.trim();
  if (i.phase === 'loading') {
    const pct = typeof i.progress === 'number' ? Math.max(0, Math.min(100, Math.round(i.progress))) : null;
    return { label: pct == null ? `${i.title}, carregando` : `${i.title}, enviando, ${pct} por cento`, disabled: true, busy: true };
  }
  if (i.phase === 'success') return { label: i.successLabel || 'Pronto', disabled: false, busy: false };
  if (i.phase === 'error') return { label: `${i.title}. ${i.errorLabel || 'Deu erro, toque para tentar de novo'}`, disabled: false, busy: false };
  if (i.disabled) return { label: reason ? `${i.title}, indisponível. ${reason}` : `${i.title}, indisponível`, disabled: true, busy: false };
  return { label: i.title, disabled: false, busy: false };
}

/** Texto visível do botão em cada estado (o motivo do cinza aparece escrito, não só some a cor). */
export function buttonText(i: { title: string; phase: Phase; disabled?: boolean; disabledReason?: string; successText?: string }): string {
  if (i.phase === 'success') return i.successText || 'Pronto';
  if (i.phase === 'idle' && i.disabled && i.disabledReason?.trim()) return i.disabledReason.trim();
  return i.title;
}

/** Fase final depois que o tempo de exibição acaba. */
export function settle(phase: Phase): Phase {
  return phase === 'success' || phase === 'error' ? 'idle' : phase;
}

export function holdMs(phase: Phase): number {
  return phase === 'success' ? SUCCESS_HOLD_MS : phase === 'error' ? ERROR_HOLD_MS : 0;
}

/** Fase de um botão controlado de fora (props loading/error), sem promessa própria. */
export function phaseFromProps(p: { loading?: boolean; own: Phase }): Phase {
  return p.loading ? 'loading' : p.own;
}

// Quando sugerir o apoio ao desenvolvedor: nunca no começo; só depois de a pessoa já estar usando o app.
// Puro (testado). Guardado só no aparelho. Nunca aparece pra quem já apoia nem navegando.

export const NUDGE_MIN_DAYS = 3;       // dias desde que entrou
export const NUDGE_MIN_OPENS = 6;      // dias diferentes em que abriu o app
export const NUDGE_SNOOZE_DAYS = 21;   // "Agora não": volta depois disso
export const NUDGE_DELAY_MS = 40_000;  // espera no mapa antes de mostrar (não aparece ao abrir)

export interface NudgeState { opens: number; lastOpenDay: string | null; lastShownAt: number | null; never: boolean }
export const EMPTY_NUDGE: NudgeState = { opens: 0, lastOpenDay: null, lastShownAt: null, never: false };

const DAY = 86_400_000;

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Conta mais uma abertura, no máximo uma por dia. */
export function countOpen(s: NudgeState, now: number): NudgeState {
  const today = dayKey(now);
  return s.lastOpenDay === today ? s : { ...s, opens: s.opens + 1, lastOpenDay: today };
}

export function parseNudge(raw: string | null): NudgeState {
  if (!raw) return EMPTY_NUDGE;
  try {
    const v = JSON.parse(raw);
    return {
      opens: Number.isFinite(v.opens) ? Math.max(0, Math.floor(v.opens)) : 0,
      lastOpenDay: typeof v.lastOpenDay === 'string' ? v.lastOpenDay : null,
      lastShownAt: Number.isFinite(v.lastShownAt) ? v.lastShownAt : null,
      never: v.never === true,
    };
  } catch { return EMPTY_NUDGE; }
}

export function shouldShowNudge(o: {
  state: NudgeState; joinedAt: string | null | undefined; now: number; tutorialDone: boolean; isSupporter: boolean;
}): boolean {
  const { state, joinedAt, now, tutorialDone, isSupporter } = o;
  if (isSupporter || state.never || !tutorialDone) return false;
  const joined = joinedAt ? Date.parse(joinedAt) : NaN;
  if (!Number.isFinite(joined) || now - joined < NUDGE_MIN_DAYS * DAY) return false;
  if (state.opens < NUDGE_MIN_OPENS) return false;
  if (state.lastShownAt != null && now - state.lastShownAt < NUDGE_SNOOZE_DAYS * DAY) return false;
  return true;
}

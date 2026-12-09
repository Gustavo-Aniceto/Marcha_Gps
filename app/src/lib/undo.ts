// Apagar com "Desfazer": o item some da tela na hora, mas só é apagado de verdade depois de UNDO_MS.
// Se a pessoa sair da tela antes, `flush()` apaga na hora (não perde o pedido). Puro e testado.
export const UNDO_MS = 5000;

export interface Timers {
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
}
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>) };

export type UndoState = 'pending' | 'done' | 'undone';

export function createUndoable(run: () => unknown, ms: number = UNDO_MS, timers: Timers = realTimers) {
  let state: UndoState = 'pending';
  const id = timers.set(() => { if (state === 'pending') { state = 'done'; void run(); } }, ms);
  return {
    get state(): UndoState { return state; },
    /** Desfez: nada é apagado. */
    undo(): boolean { if (state !== 'pending') return false; state = 'undone'; timers.clear(id); return true; },
    /** Apaga agora (saiu da tela). */
    flush(): boolean { if (state !== 'pending') return false; state = 'done'; timers.clear(id); void run(); return true; },
  };
}

// Vibração: o mapa dos tipos de toque (puro, testado). Nunca vibrar em rolagem nem em loop.
export type HapticKind = 'tap' | 'select' | 'success' | 'warn' | 'error' | 'heavy';

/** Navegador (Chrome do Android): padrão em milissegundos. Safari/iPhone não vibra (limite do navegador). */
export const WEB_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  select: 12,
  success: [14, 40, 14],
  warn: [20, 50, 20],
  error: [30, 40, 30, 40, 30],
  heavy: 40,
};

/** Aparelho nativo (expo-haptics): nome do tipo e do estilo. */
export const NATIVE_KIND: Record<HapticKind, { type: 'impact' | 'notification' | 'selection'; style: string }> = {
  tap: { type: 'impact', style: 'Light' },
  select: { type: 'selection', style: 'Selection' },
  success: { type: 'notification', style: 'Success' },
  warn: { type: 'notification', style: 'Warning' },
  error: { type: 'notification', style: 'Error' },
  heavy: { type: 'impact', style: 'Heavy' },
};

/** Soma dos tempos de um padrão (pra conferir que nenhum passa de 300 ms). */
export function patternMs(p: number | number[]): number {
  return Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p;
}

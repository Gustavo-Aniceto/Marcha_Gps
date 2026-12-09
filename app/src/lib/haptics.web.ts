// Vibração no navegador (Chrome do Android). iPhone/Safari ignora: tudo bem, o resto do feedback continua.
import { WEB_PATTERNS, type HapticKind } from './hapticsMap';

let enabled = true;
export function setHapticsEnabled(on: boolean) { enabled = on; }

export function haptic(kind: HapticKind = 'tap'): void {
  if (!enabled) return;
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav && typeof nav.vibrate === 'function') nav.vibrate(WEB_PATTERNS[kind]);
  } catch { /* sem vibração: segue sem */ }
}

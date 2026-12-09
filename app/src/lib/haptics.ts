// Vibração no app nativo (expo-haptics). No navegador o arquivo haptics.web.ts toma o lugar.
import * as Haptics from 'expo-haptics';
import type { HapticKind } from './hapticsMap';

let enabled = true;
export function setHapticsEnabled(on: boolean) { enabled = on; }

export function haptic(kind: HapticKind = 'tap'): void {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'select': void Haptics.selectionAsync(); break;
      case 'success': void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); break;
      case 'warn': void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); break;
      case 'error': void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); break;
      case 'heavy': void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); break;
      default: void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch { /* sem vibração: segue sem */ }
}

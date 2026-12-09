// Movimento: "reduzir movimento" do aparelho/navegador e a mola padrão. As trocas de estado continuam
// (cor, texto, check); só sai o tremer, o pulo e o deslize.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/** Mola padrão dos botões e interruptores (RN Animated.spring). */
export const SPRING = { friction: 6, tension: 220 } as const;

/** O Animated nativo só roda fora do navegador; no site ele cai pro JS e avisa no console. */
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    try {
      AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduce(!!v); }).catch(() => {});
      const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => { if (alive) setReduce(!!v); });
      return () => { alive = false; sub?.remove?.(); };
    } catch {
      return () => { alive = false; };
    }
  }, []);
  return reduce;
}

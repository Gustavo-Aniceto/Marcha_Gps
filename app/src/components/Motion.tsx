// Microanimações reutilizáveis: interruptor com mola, ícone que "pula" e botão de segurar pra confirmar.
// Usam só o Animated do React Native (funciona no site e no app, sem biblioteca nova) e respeitam
// "reduzir movimento": a troca de estado continua, só some o deslize/pulo.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '../theme/tokens';
import { haptic } from '../lib/haptics';
import { SPRING, USE_NATIVE_DRIVER, useReducedMotion } from '../lib/motion';

const TRACK_W = 52;
const TRACK_H = 30;
const THUMB = 24;
const PAD = 3;

/** Interruptor com mola (no lugar do Switch do sistema). Mesma ideia: value + onValueChange. */
export function SpringSwitch({ value, onValueChange, accessibilityLabel, disabled }: {
  value: boolean; onValueChange: (v: boolean) => void; accessibilityLabel: string; disabled?: boolean;
}) {
  const reduce = useReducedMotion();
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { x.setValue(value ? 1 : 0); return; }
    Animated.spring(x, { toValue: value ? 1 : 0, ...SPRING, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [value, reduce, x]);
  const tx = x.interpolate({ inputRange: [0, 1], outputRange: [PAD, TRACK_W - THUMB - PAD] });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      onPress={() => { haptic('select'); onValueChange(!value); }}
      style={[s.track, { backgroundColor: value ? colors.neon : colors.lineStrong, opacity: disabled ? 0.45 : 1 }]}
    >
      <Animated.View style={[s.thumb, { backgroundColor: value ? colors.bg : colors.textDim, transform: [{ translateX: tx }] }]} />
    </Pressable>
  );
}

/** Faz o filho "pular" quando `active` passa de falso pra verdadeiro (ex.: coração de curtir). Não pula ao abrir a tela. */
export function Pop({ active, children }: { active: boolean; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  const prev = useRef(active);
  useEffect(() => {
    if (first.current) { first.current = false; prev.current = active; return; }
    const was = prev.current;
    prev.current = active;
    if (!active || was) return;
    haptic('tap');
    if (reduce) return;
    scale.setValue(0.8);
    Animated.spring(scale, { toValue: 1, friction: 3.2, tension: 260, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [active, reduce, scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/**
 * Botão de segurar pra confirmar (apagar de verdade). Uma barra enche enquanto segura; soltou antes, volta.
 * Leitor de tela: a ação "ativar" confirma direto (não dá pra segurar com o leitor ligado).
 */
export function HoldButton({ title, holdingTitle = 'Continue segurando…', onConfirm, ms = 1500, disabled, busy }: {
  title: string; holdingTitle?: string; onConfirm: () => unknown; ms?: number; disabled?: boolean; busy?: boolean;
}) {
  const fill = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const fired = useRef(false);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const cancel = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    fill.stopAnimation();
    Animated.timing(fill, { toValue: 0, duration: 140, useNativeDriver: false }).start();
    setHolding(false);
  };
  const start = () => {
    if (disabled || busy) return;
    fired.current = false;
    setHolding(true); setHint(false);
    haptic('tap');
    fill.setValue(0);
    Animated.timing(fill, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: false }).start();
    timer.current = setTimeout(() => {
      timer.current = null; fired.current = true; setHolding(false);
      haptic('heavy');
      Promise.resolve(onConfirm()).catch(() => {}).finally(() => fill.setValue(0));
    }, ms);
  };
  const end = () => {
    const wasFired = fired.current;
    cancel();
    if (!wasFired) setHint(true); // soltou cedo: explica
  };
  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const off = !!disabled || !!busy;
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. Segure por ${(ms / 1000).toLocaleString('pt-BR')} segundos para confirmar`}
        accessibilityState={{ disabled: off, busy: !!busy }}
        accessibilityActions={[{ name: 'activate', label: 'Confirmar agora' }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate' && !off) { haptic('heavy'); Promise.resolve(onConfirm()).catch(() => {}); } }}
        disabled={off}
        onPressIn={start}
        onPressOut={end}
        style={[s.hold, { opacity: off ? 0.45 : 1 }]}
      >
        <Animated.View pointerEvents="none" style={[s.holdFill, { width }]} />
        <Text style={s.holdText}>{busy ? 'Apagando…' : holding ? holdingTitle : title}</Text>
      </Pressable>
      {hint && !holding ? <Text style={s.hint}>Segure o botão até encher pra confirmar.</Text> : null}
    </View>
  );
}

const APressable = Animated.createAnimatedComponent(Pressable);

/** Botão redondo/pílula flutuante do mapa: encolhe ao apertar e vibra de leve. O estilo (posição, cor) vem de fora. */
export function GlassPress({ style, onPress, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <APressable
      {...rest}
      onPress={(e) => { haptic('tap'); onPress?.(e); }}
      onPressIn={() => { if (!reduce) Animated.timing(scale, { toValue: 0.93, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }).start(); }}
      onPressOut={() => { if (!reduce) Animated.spring(scale, { toValue: 1, ...SPRING, useNativeDriver: USE_NATIVE_DRIVER }).start(); }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </APressable>
  );
}

/** Ícone ☰ que gira até virar X quando `open`. Respeita "reduzir movimento" (troca direto). */
export function MenuIcon({ open, color, size = 22 }: { open: boolean; color: string; size?: number }) {
  const reduce = useReducedMotion();
  const p = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { p.setValue(open ? 1 : 0); return; }
    Animated.timing(p, { toValue: open ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [open, reduce, p]);
  const gap = size * 0.3;
  const h = 2.2;
  const bar = { position: 'absolute' as const, left: size * 0.16, width: size * 0.68, height: h, borderRadius: h, backgroundColor: color };
  const top = size / 2 - h / 2;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Animated.View style={[bar, { top: top - gap, transform: [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, gap] }) },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }]} />
      <Animated.View style={[bar, { top, opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} />
      <Animated.View style={[bar, { top: top + gap, transform: [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -gap] }) },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-45deg'] }) }] }]} />
    </View>
  );
}

const s = StyleSheet.create({
  track: { width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, justifyContent: 'center' },
  thumb: { position: 'absolute', left: 0, top: (TRACK_H - THUMB) / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
  hold: { minHeight: 52, borderRadius: radius.reto, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.panelAlt,
          overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  holdFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.danger, opacity: 0.55 },
  holdText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  hint: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
});


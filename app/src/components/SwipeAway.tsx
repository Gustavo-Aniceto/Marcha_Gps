// Cartão que some ao arrastar pra cima (ex.: aviso de lombada/valeta no mapa).
// Arrastou mais que `threshold` (ou jogou rápido pra cima): chama onDismiss. Menos que isso: volta pro lugar.
import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, type StyleProp, type ViewStyle } from 'react-native';

export function SwipeAway({ children, onDismiss, style, threshold = 40 }:
  { children: React.ReactNode; onDismiss: () => void; style?: StyleProp<ViewStyle>; threshold?: number }) {
  const y = useRef(new Animated.Value(0)).current;
  const gone = useRef(false);
  const pan = useMemo(() => PanResponder.create({
    // só pega o gesto se for pra cima (deixa toque e arrasto do mapa em paz)
    onMoveShouldSetPanResponder: (_e, g) => g.dy < -6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => { y.setValue(Math.min(0, g.dy)); },
    onPanResponderRelease: (_e, g) => {
      if (!gone.current && (g.dy < -threshold || g.vy < -0.6)) {
        gone.current = true;
        Animated.timing(y, { toValue: -220, duration: 160, useNativeDriver: false }).start(() => onDismiss());
      } else {
        Animated.spring(y, { toValue: 0, useNativeDriver: false }).start();
      }
    },
    onPanResponderTerminate: () => { Animated.spring(y, { toValue: 0, useNativeDriver: false }).start(); },
  }), [onDismiss, threshold, y]);
  const opacity = y.interpolate({ inputRange: [-160, 0], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <Animated.View {...pan.panHandlers} style={[style, { transform: [{ translateY: y }], opacity }]}
                   accessibilityHint="Arraste pra cima pra tirar do mapa">
      {children}
    </Animated.View>
  );
}

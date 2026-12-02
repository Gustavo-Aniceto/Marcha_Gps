// Topo das telas de entrada: foto dos carros do app à noite (render dos carros CC0 da Kenney, docs/arte/login-cena.html)
// com o ícone e o nome do app por cima. O conteúdo da tela sobe um pouco por cima do fim da foto.
import React, { useId } from 'react';
import { Image, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, fonts } from '../theme/tokens.ts';

const HERO = require('../../assets/login-hero.jpg');
const APP_ICON = require('../../assets/app-icon.png');

export const HERO_OVERLAP = 56;

export function AuthHero() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // id único: a tela de convite fica montada por baixo da de entrar, e com o mesmo id o degradê some
  const fadeId = `authFade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const h = Math.round(Math.min(340, Math.max(220, height * 0.36)));
  return (
    <View style={{ height: h + insets.top, backgroundColor: '#050607', overflow: 'hidden' }}>
      <Image source={HERO} resizeMode="cover" accessibilityLabel="Carros com neon numa rua à noite"
             style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
      <Svg style={{ position: 'absolute', top: 0, left: 0 }} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity={0.75} />
            <Stop offset="0.3" stopColor={colors.bg} stopOpacity={0} />
            <Stop offset="0.55" stopColor={colors.bg} stopOpacity={0.05} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${fadeId})`} />
      </Svg>
      <View style={{ position: 'absolute', top: insets.top + 16, left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Image source={APP_ICON} accessibilityLabel="Ícone do Marcha GPS"
               style={{ width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }} />
        <View>
          <Text style={{ fontFamily: fonts.brand, fontSize: 24, color: colors.neon, letterSpacing: 1.4 }} accessibilityRole="header">
            MARCHA <Text style={{ color: colors.text }}>GPS</Text>
          </Text>
          <Text style={{ color: colors.textDim, fontSize: 13 }}>Carros modificados e originais</Text>
        </View>
      </View>
    </View>
  );
}

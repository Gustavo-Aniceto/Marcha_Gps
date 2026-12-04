// Seção que abre e fecha (título, contador e um resumo à direita). Deixa telas cheias de coisa mais limpas:
// o que importa agora começa aberto, o resto fica fechado com o número do lado.
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Icon, type IconName } from './Icon';
import { colors, corner } from '../theme/tokens.ts';

export function Section({ title, icon, count, badge, right, defaultOpen = false, accent = colors.neon, children }: {
  title: string; icon?: IconName; count?: number; badge?: number; right?: React.ReactNode;
  defaultOpen?: boolean; accent?: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={{ borderRadius: corner.card, borderWidth: 1, borderColor: open ? colors.lineStrong : colors.line,
                   backgroundColor: colors.panel, overflow: 'hidden' }}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}
                 accessibilityLabel={`${title}${count != null ? `, ${count}` : ''}${badge ? `, ${badge} novos` : ''}`}
                 style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14,
                                            backgroundColor: pressed ? colors.panelAlt : 'transparent' })}>
        {icon && <Icon name={icon} size={20} color={open ? accent : colors.textDim} />}
        <Text style={{ flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>
          {title}{count != null ? <Text style={{ color: colors.textMuted, fontWeight: '600' }}>  {count}</Text> : null}
        </Text>
        {!!badge && (
          <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{badge}</Text>
          </View>
        )}
        {!open && right}
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.textMuted} strokeWidth={2.4} strokeLinecap="round"
             style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Path d="M9.5 6l6 6-6 6" />
        </Svg>
      </Pressable>
      {open && <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10 }}>{children}</View>}
    </View>
  );
}

/** Botão quadradinho com ícone (atalhos da equipe). */
export function Tile({ icon, label, onPress, accent = colors.neon, badge }:
  { icon: IconName; label: string; onPress: () => void; accent?: string; badge?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
               style={({ pressed }) => ({ flexBasis: '30%', flexGrow: 1, minHeight: 104, borderRadius: 18, borderWidth: 1, borderColor: colors.line,
                                          backgroundColor: pressed ? colors.panelAlt : colors.panel, alignItems: 'center', justifyContent: 'center',
                                          gap: 8, paddingHorizontal: 6 })}>
      <View>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: accent + '55',
                       alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={22} color={accent} />
        </View>
        {!!badge && (
          <View style={{ position: 'absolute', top: -6, right: -12, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger,
                         alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{badge}</Text>
          </View>
        )}
      </View>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center' }} numberOfLines={2}>{label}</Text>
    </Pressable>
  );
}

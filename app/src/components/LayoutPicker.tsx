// Escolha do desenho de pista, com miniatura de cada um. Cada desenho tem o próprio ranking.
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { DRAG_LAYOUTS } from '../lib/gameLayouts.ts';
import { DRIFT_LAYOUTS, ARENA_R } from '../lib/driftPhysics.ts';
import { colors, fonts } from '../theme/tokens.ts';

type Item = { id: string; name: string; sub: string; art: React.ReactNode };

function items(game: 'arrancada' | 'drift'): Item[] {
  if (game === 'drift') {
    return DRIFT_LAYOUTS.map((l) => ({
      id: l.id, name: l.name, sub: l.sub,
      art: (
        <Svg width={56} height={56} viewBox={`${-ARENA_R - 2} ${-ARENA_R - 2} ${ARENA_R * 2 + 4} ${ARENA_R * 2 + 4}`}>
          <Circle r={ARENA_R} fill="#1D2027" stroke="#C6FF3D" strokeWidth={2.5} strokeOpacity={0.8} />
          {l.cones.map((c, i) => <Circle key={i} cx={c.x} cy={c.y} r={c.r} fill={c.r > 10 ? '#2B303A' : '#FF7A1A'} stroke={c.r > 10 ? '#C6FF3D' : 'none'} strokeWidth={2} strokeOpacity={0.6} />)}
        </Svg>
      ),
    }));
  }
  const max = Math.max(...DRAG_LAYOUTS.map((l) => l.len));
  return DRAG_LAYOUTS.map((l) => ({
    id: l.id, name: l.name, sub: l.sub,
    art: (
      <Svg width={56} height={56} viewBox="0 0 56 56">
        <Rect x={14} y={2} width={28} height={52} rx={4} fill="#1D2027" />
        <Line x1={28} y1={4} x2={28} y2={52} stroke="#FFFFFF" strokeOpacity={0.3} strokeDasharray="3 3" />
        <Rect x={14} y={54 - 50 * (l.len / max)} width={28} height={3} fill="#F2F2F2" />
        <Rect x={14} y={2 + (54 - 50 * (l.len / max)) - 2} width={28} height={0} />
      </Svg>
    ),
  }));
}

export function LayoutPicker({ game, value, onChange }: { game: 'arrancada' | 'drift'; value: string; onChange: (id: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>Desenho da pista · cada um tem o seu ranking</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {items(game).map((it) => {
          const on = it.id === value;
          return (
            <Pressable key={it.id} onPress={() => onChange(it.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Pista ${it.name}`}
                       style={{ width: 104, borderRadius: 16, padding: 8, gap: 4, alignItems: 'center', borderWidth: 2, borderColor: on ? colors.neon : colors.line, backgroundColor: colors.panelAlt }}>
              {it.art}
              <Text style={{ color: on ? colors.neon : colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>{it.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 10, textAlign: 'center' }} numberOfLines={2}>{it.sub}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

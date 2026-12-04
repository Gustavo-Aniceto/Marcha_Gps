// Escolha de pista dos minijogos: fichinhas com a cor de cada uma.
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { TRACKS, type TrackId } from '../lib/gameTracks.ts';
import { colors, fonts } from '../theme/tokens.ts';

export function TrackPicker({ value, onChange }: { value: TrackId; onChange: (t: TrackId) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>Pista</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TRACKS.map((t) => {
          const on = t.id === value;
          return (
            <Pressable key={t.id} onPress={() => onChange(t.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Pista ${t.name}`}
                       style={{ width: 112, borderRadius: 16, padding: 8, gap: 6, borderWidth: 2, borderColor: on ? t.accent : colors.line, backgroundColor: colors.panelAlt }}>
              <View style={{ height: 38, borderRadius: 10, backgroundColor: t.drag.bg, overflow: 'hidden', flexDirection: 'row' }}>
                <View style={{ flex: 1, borderRightWidth: 2, borderColor: t.drag.lane }} />
                <View style={{ flex: 1 }} />
                <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, backgroundColor: t.accent }} />
                <View style={{ position: 'absolute', left: 0, bottom: 0, top: 0, width: 4, backgroundColor: t.drag.edge, opacity: 0.8 }} />
              </View>
              <Text style={{ color: on ? t.accent : colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>{t.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 10 }} numberOfLines={1}>{t.sub}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

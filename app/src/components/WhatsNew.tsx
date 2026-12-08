// Card "O que há de novo": abre uma vez por atualização com o que mudou, pra pessoa aprender as funcionalidades novas.
// Guarda no aparelho o id da última novidade vista. Conta nova (ainda no tutorial) não vê: o tutorial já ensina.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Icon, IconBadge } from './Icon';
import { LATEST_NOVIDADE, novidadesPendentes, type Novidade } from '../lib/novidades.ts';
import { colors, corner, fonts } from '../theme/tokens.ts';

export const NOVIDADES_KEY = 'marcha.novidades.visto';

export function NovidadeRow({ n, onGo }: { n: Novidade; onGo?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <IconBadge name={n.icon} size={40} color={colors.neon} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 16 }}>{n.title}</Text>
        <Text style={{ color: colors.textDim, lineHeight: 20 }}>{n.text}</Text>
        {n.where ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>Onde: {n.where}</Text> : null}
        {n.link && onGo ? (
          <Pressable onPress={onGo} accessibilityRole="button" accessibilityLabel={`Ver agora: ${n.title}`} style={{ alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ color: colors.neon, fontWeight: '800' }}>Ver agora ›</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** `enabled`: logado e fora do tutorial. `silent`: no tutorial (só marca como visto, sem abrir). */
export function WhatsNew({ enabled, silent }: { enabled: boolean; silent: boolean }) {
  const router = useRouter();
  const [list, setList] = useState<Novidade[]>([]);

  useEffect(() => {
    if (!enabled && !silent) return;
    let alive = true;
    (async () => {
      let seen: string | null = null;
      try { seen = await AsyncStorage.getItem(NOVIDADES_KEY); } catch { /* sem armazenamento */ }
      if (silent) { if (!seen) { try { await AsyncStorage.setItem(NOVIDADES_KEY, LATEST_NOVIDADE); } catch { /* ok */ } } return; }
      if (alive) setList(novidadesPendentes(seen));
    })();
    return () => { alive = false; };
  }, [enabled, silent]);

  async function close(go?: string) {
    setList([]);
    try { await AsyncStorage.setItem(NOVIDADES_KEY, LATEST_NOVIDADE); } catch { /* ok */ }
    if (go) router.push(go as never);
  }

  if (!enabled || list.length === 0) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => close()}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 18 }}>
        <View style={{ maxHeight: '86%', borderRadius: corner.card, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="bell" size={18} color={colors.neon} />
            <Text style={{ color: colors.neon, fontFamily: fonts.mono, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>O QUE HÁ DE NOVO</Text>
          </View>
          <ScrollView contentContainerStyle={{ gap: 18 }}>
            {list.map((n) => <NovidadeRow key={n.id} n={n} onGo={n.link ? () => close(n.link) : undefined} />)}
          </ScrollView>
          <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Entendi"
                     style={{ minHeight: 52, borderRadius: 26, backgroundColor: colors.neon, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontWeight: '900', fontSize: 16 }}>Entendi</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

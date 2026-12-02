// Pedir ajuda (SOS): escolhe o que aconteceu, manda. Todo mundo das equipes recebe com o lugar exato
// (mesmo no modo fantasma). Emergência com ferido: 192/193 primeiro.
import React, { useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Screen, Title } from '../src/components/ui';
import { Icon } from '../src/components/Icon';
import { db } from '../src/lib/db';
import { friendlyError } from '../src/lib/errors.ts';
import { lastKnownPosition } from '../src/lib/lastPosition';
import { SOS_KINDS, type SosKind } from '../src/lib/sos.ts';
import { colors, corner } from '../src/theme/tokens.ts';

const HOLD_MS = 1500;

export default function SosPedir() {
  const router = useRouter();
  const [kind, setKind] = useState<SosKind | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!kind || busy) return;
    setHolding(false);
    const pos = lastKnownPosition();
    if (!pos) { setError('Não achei sua localização. Ligue o GPS (e libere a localização pro app) e tente de novo.'); return; }
    setBusy(true); setError(null);
    const { data, error: e } = await db.rpc('send_sos', { p_kind: kind, p_lat: pos.lat, p_lon: pos.lon, p_message: msg.trim() || null });
    setBusy(false);
    if (e) { setError(friendlyError(e)); return; }
    router.replace({ pathname: '/sos/[id]', params: { id: String(data) } });
  }

  return (
    <Screen>
      <Title back="/">Pedir ajuda</Title>
      <Body dim>Todo mundo das suas equipes recebe o aviso com o lugar exato onde você está, mesmo no modo fantasma.</Body>

      <View style={{ padding: 12, borderRadius: corner.field, borderWidth: 1, borderColor: 'rgba(255,90,90,0.45)', backgroundColor: 'rgba(255,90,90,0.08)', gap: 8 }}>
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
          Tem alguém ferido ou correndo perigo? Ligue antes pro socorro.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[{ n: '192', l: 'SAMU 192' }, { n: '193', l: 'Bombeiros 193' }, { n: '190', l: 'Polícia 190' }].map((x) => (
            <Pressable key={x.n} onPress={() => Linking.openURL(`tel:${x.n}`).catch(() => {})} accessibilityRole="link"
                       style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.danger, fontWeight: '800', fontSize: 13 }}>{x.l}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>O que aconteceu?</Text>
      {SOS_KINDS.map((k) => {
        const on = kind === k.kind;
        return (
          <Pressable key={k.kind} onPress={() => setKind(k.kind)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                     style={{ minHeight: 60, borderRadius: corner.card, borderWidth: on ? 2 : 1, borderColor: on ? colors.danger : colors.line,
                              backgroundColor: on ? 'rgba(255,90,90,0.10)' : colors.panel, paddingHorizontal: 16,
                              flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name={k.kind === 'ajuda' ? 'alert' : 'car'} size={22} color={on ? colors.danger : colors.textDim} />
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{k.label}</Text>
          </Pressable>
        );
      })}

      <TextInput value={msg} onChangeText={(t) => setMsg(t.slice(0, 200))} placeholder="Recado (opcional): ex.: pneu furou, estou no acostamento"
                 placeholderTextColor={colors.textMuted} multiline accessibilityLabel="Recado pra equipe"
                 style={{ minHeight: 70, borderRadius: corner.field, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panelAlt,
                          color: colors.text, padding: 12, fontSize: 15, textAlignVertical: 'top' }} />

      {error && <Text style={{ color: colors.danger, fontSize: 14, lineHeight: 20 }} accessibilityLiveRegion="polite">{error}</Text>}

      {/* segurar pra enviar: evita pedido sem querer (toque rápido só explica) */}
      <Pressable onPress={() => kind && setHint(true)} onLongPress={send} delayLongPress={HOLD_MS}
                 onPressIn={() => kind && setHolding(true)} onPressOut={() => setHolding(false)}
                 disabled={!kind || busy} accessibilityRole="button"
                 accessibilityLabel="Avisar minhas equipes" accessibilityHint="Segure o botão por um segundo e meio pra enviar"
                 accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') send(); }}
                 style={({ pressed }) => ({ minHeight: 58, borderRadius: corner.field, backgroundColor: colors.danger, alignItems: 'center',
                                             justifyContent: 'center', opacity: !kind || busy ? 0.45 : pressed ? 0.85 : 1 })}>
        <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>
          {busy ? 'Avisando…' : holding ? 'Continue segurando…' : 'Segure pra avisar minhas equipes'}
        </Text>
      </Pressable>
      {hint && !busy && (
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }} accessibilityLiveRegion="polite">
          Pra não mandar sem querer, segure o botão até enviar.
        </Text>
      )}
    </Screen>
  );
}

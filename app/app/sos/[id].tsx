// Um pedido de ajuda (SOS): onde está, há quanto tempo, quem está indo.
// Quem recebeu: "Estou indo" e abrir o caminho no Marcha, Waze ou Google Maps. Quem pediu (ou admin): "Tá tudo bem".
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Body, Button, Card, Screen, Title } from '../../src/components/ui';
import { Avatar } from '../../src/components/Avatar';
import { db } from '../../src/lib/db';
import { friendlyError } from '../../src/lib/errors.ts';
import { haversineM } from '../../src/lib/geo.ts';
import { lastKnownPosition } from '../../src/lib/lastPosition';
import { formatDistance } from '../../src/lib/nav.ts';
import { useNavigation } from '../../src/lib/navigation';
import { goingText, sosAge, sosKindText } from '../../src/lib/sos.ts';
import { googleMapsUrl, wazeUrl } from '../../src/lib/trip.ts';
import { chrome, colors, corner } from '../../src/theme/tokens.ts';

interface Sos {
  id: string; username: string; avatar_key: string | null; kind: string; message: string | null; lat: number; lon: number;
  created_at: string; updated_at: string; resolved_at: string | null; mine: boolean; i_am_going: boolean; going: string[];
}

export default function SosDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const nav = useNavigation();
  const [sos, setSos] = useState<Sos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    const { data, error: e } = await db.rpc('sos_detail', { p_id: id }).maybeSingle();
    if (e) { setError(friendlyError(e)); return; }
    setSos(data as Sos | null);
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(() => { load(); setNow(Date.now()); }, 20_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(fn: 'sos_going' | 'resolve_sos') {
    setBusy(true); setError(null);
    const { error: e } = await db.rpc(fn, { p_id: id });
    setBusy(false);
    if (e) setError(friendlyError(e)); else load();
  }

  if (!sos) {
    return (
      <Screen>
        <Title back="/">Pedido de ajuda</Title>
        {error ? <Body>{error}</Body> : <Body dim>Carregando…</Body>}
      </Screen>
    );
  }

  const open = !sos.resolved_at;
  const me = lastKnownPosition();
  const dist = me ? haversineM(me.lat, me.lon, sos.lat, sos.lon) : null;
  const place = { id: `sos-${sos.id}`, name: `SOS de @${sos.username}`, detail: sosKindText(sos.kind), lat: sos.lat, lon: sos.lon };
  const going = goingText(sos.going);

  return (
    <Screen>
      <Title back="/">{sos.mine ? 'Seu pedido de ajuda' : 'Pedido de ajuda'}</Title>
      <Card accent={open ? colors.danger : colors.line}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar username={sos.username} avatarKey={sos.avatar_key} size={52} ring={open ? colors.danger : undefined} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>@{sos.username}</Text>
            <Text style={{ color: open ? colors.danger : colors.textMuted, fontSize: 14, fontWeight: '700' }}>
              {open ? sosKindText(sos.kind) : 'Encerrado: tá tudo bem'}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              Pediu {sosAge(sos.created_at, now)}{dist != null ? ` · ${formatDistance(dist)} de você` : ''}
            </Text>
          </View>
        </View>
        {sos.message ? <Body>“{sos.message}”</Body> : null}
        {going ? <Text style={{ color: colors.neon, fontWeight: '700' }}>{going}</Text> : open ? <Body dim>Ninguém confirmou que está indo ainda.</Body> : null}
      </Card>

      {open && !sos.mine && (
        <>
          <Button title={sos.i_am_going ? 'Você está indo ✓' : 'Estou indo'} color={colors.danger} loading={busy}
                  disabled={sos.i_am_going} onPress={() => act('sos_going')} />
          <Body dim>Ir até o local:</Body>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Marcha" onPress={() => { nav.start(place, me); router.replace('/'); }} />
            <Chip label="Waze" color={chrome.locate} onPress={() => Linking.openURL(wazeUrl(sos)).catch(() => {})} />
            <Chip label="Google Maps" onPress={() => { const u = googleMapsUrl([place], me); if (u) Linking.openURL(u).catch(() => {}); }} />
          </View>
        </>
      )}

      {open && sos.mine && (
        <>
          <Body dim>Sua posição continua indo pra equipe enquanto o pedido estiver aberto (com o app aberto). Fica em lugar seguro.</Body>
          <Button title="Tá tudo bem, encerrar" variant="secondary" loading={busy} onPress={() => act('resolve_sos')} />
        </>
      )}
      {open && !sos.mine && (
        <Text style={{ color: colors.textMuted, fontSize: 13 }} onPress={() => act('resolve_sos')} accessibilityRole="button">
          É admin da equipe e já resolveram? Toque aqui pra encerrar.
        </Text>
      )}
      {error && <Text style={{ color: colors.danger, fontSize: 14 }}>{error}</Text>}
    </Screen>
  );
}

function Chip({ label, onPress, color }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
               style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: corner.field, borderWidth: 1, borderColor: color ?? colors.lineStrong,
                                           backgroundColor: color ?? colors.panelAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ color: color ? '#FFFFFF' : colors.text, fontWeight: '800', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

// Modo evento: o QR do convite aparece grande no celular do master/fundador/staff. Cada pessoa escaneia e ganha
// o próprio convite; assim que alguém usa, o próximo QR aparece sozinho. Convite ligado a um evento já confirma
// a presença de quem entrar (redeem_invite).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Body, Button, Card, ErrorText, Mono, Screen, Title } from '../src/components/ui';
import { db } from '../src/lib/db';
import { useSession } from '../src/lib/session';
import { friendlyError } from '../src/lib/errors.ts';
import { inviteLink } from '../src/lib/share';
import { colors, corner } from '../src/theme/tokens.ts';

interface Ev { id: string; title: string; starts_at: string; place_name: string | null; crew_name: string }

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function ConviteEvento() {
  const router = useRouter();
  const { profile, refreshProfile } = useSession();
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [eventId, setEventId] = useState<string | null | undefined>(undefined); // undefined = ainda escolhendo
  const [code, setCode] = useState<string | null>(null);
  const [joined, setJoined] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<string | null>(null);

  useFocusEffect(useCallback(() => {
    db.rpc('my_event_invite_events').then(({ data }) => setEvents((data ?? []) as Ev[]));
  }, []));

  const next = useCallback(async (ev: string | null) => {
    setBusy(true); setError(null);
    const { data, error: e } = await db.rpc('create_event_invite', { p_event: ev });
    setBusy(false);
    if (e) { setError(friendlyError(e)); setCode(null); codeRef.current = null; return; }
    setCode(data as string); codeRef.current = data as string;
    refreshProfile();
  }, [refreshProfile]);

  // tela acesa enquanto mostra o QR
  useEffect(() => {
    if (!code) return;
    activateKeepAwakeAsync('convite-evento').catch(() => {});
    return () => { Promise.resolve().then(() => deactivateKeepAwake('convite-evento')).catch(() => {}); };
  }, [code]);

  // confere a cada 3 s se alguém usou; usou, mostra quem entrou e já gera o próximo
  useEffect(() => {
    if (!code || eventId === undefined) return;
    const t = setInterval(async () => {
      const c = codeRef.current;
      if (!c) return;
      const { data } = await db.rpc('my_invite_status', { p_code: c });
      const row = ((data ?? []) as { used: boolean; username: string | null }[])[0];
      if (row?.used && codeRef.current === c) {
        codeRef.current = null;
        setJoined((j) => [row.username ?? 'alguém', ...j]);
        next(eventId);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [code, eventId, next]);

  const start = (ev: string | null) => { setEventId(ev); setJoined([]); next(ev); };
  const [unlimited, setUnlimited] = useState(false);
  useEffect(() => { db.rpc('unlimited_invites').then(({ data }) => setUnlimited(data === true)); }, []);
  const left = profile?.is_master || unlimited ? null : profile?.invites_left ?? 0;
  const ev = events?.find((e) => e.id === eventId);

  if (eventId === undefined) {
    return (
      <Screen>
        <Title back="/equipes">Modo evento</Title>
        <Body dim>
          Mostre o QR no seu celular: cada pessoa escaneia com a câmera e ganha o próprio convite. Assim que ela usa,
          aparece o próximo QR sozinho. Quem entrar por um evento já fica com presença confirmada nele.
        </Body>
        {left != null && <Mono color={left > 0 ? colors.textDim : colors.danger}>{`${left} CONVITES RESTANDO`}</Mono>}
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 6 }}>Qual evento?</Text>
        {events === null && <Body dim>Carregando…</Body>}
        {events?.map((e) => (
          <Pressable key={e.id} onPress={() => start(e.id)} accessibilityRole="button" accessibilityLabel={`Usar no evento ${e.title}`}
                     style={({ pressed }) => ({ padding: 14, borderRadius: corner.card, borderWidth: 1, borderColor: colors.line,
                                                backgroundColor: pressed ? colors.panelAlt : colors.panel, gap: 4 })}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{e.title}</Text>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>{`${when(e.starts_at)} · ${e.crew_name}${e.place_name ? ` · ${e.place_name}` : ''}`}</Text>
          </Pressable>
        ))}
        {events?.length === 0 && (
          <Body dim>Nenhum evento da sua equipe nos próximos 14 dias. Crie o evento em Equipes (e marque a outra equipe como convidada) pra ligar os convites a ele.</Body>
        )}
        <Button title="Sem evento, só convites" variant="secondary" onPress={() => start(null)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title back="/equipes">{ev ? ev.title : 'Convites na hora'}</Title>
      <Mono>{`${joined.length} ${joined.length === 1 ? 'PESSOA ENTROU' : 'PESSOAS ENTRARAM'}${left != null ? ` · ${left} CONVITES RESTANDO` : ''}`}</Mono>
      <Card style={{ alignItems: 'center', backgroundColor: '#FFFFFF', gap: 10 }}>
        {code ? (
          <>
            <View accessible accessibilityLabel={`QR do convite ${code}`}>
              <QRCode value={inviteLink(code)} size={260} color={colors.ink} backgroundColor="#FFFFFF" />
            </View>
            <Text style={{ color: colors.ink, fontSize: 28, fontWeight: '800', letterSpacing: 3 }} selectable>{code}</Text>
          </>
        ) : (
          <Text style={{ color: colors.ink, fontSize: 16, padding: 40 }}>{busy ? 'Gerando convite…' : 'Sem QR agora'}</Text>
        )}
      </Card>
      <Body dim>Aponte a câmera do celular da pessoa pro QR. Ela entra, escolhe o nome e faz o tutorial rapidinho.</Body>
      <ErrorText>{error}</ErrorText>
      {joined[0] && (
        <Text style={{ color: colors.neon, fontSize: 15, fontWeight: '700' }} accessibilityLiveRegion="polite">
          {`@${joined[0]} entrou ✓ · próximo QR na tela`}
        </Text>
      )}
      <Button title="Próximo QR (a pessoa já anotou o código)" variant="secondary" disabled={busy || !code}
              onPress={() => next(eventId ?? null)} />
      <Button title="Encerrar" onPress={() => router.replace('/equipes')} />
    </Screen>
  );
}

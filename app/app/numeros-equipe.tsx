// Números da equipe: o fundador/admin vê só a própria equipe (o banco recusa as outras). Tudo de crew_stats().
// Com mais de uma equipe, escolhe qual em cima.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Body, Card, ErrorText, Label, Pills, Screen, Title } from '../src/components/ui';
import { db } from '../src/lib/db';
import { useSession } from '../src/lib/session';
import { friendlyError } from '../src/lib/errors.ts';
import { colors, fonts } from '../src/theme/tokens.ts';

interface CrewStats {
  name: string;
  members: { verified: number; pending: number; joined_30d: number; active_7d: number; with_car: number; staff: number };
  requests_open: number;
  activity_30d: { posts: number; events: number; checkins: number; convoys: number; sos: number };
  events_upcoming: number;
  joins_14d: { day: string; n: number }[];
  top_xp: { username: string; xp: number; role: string }[];
}

const n = (v: number) => v.toLocaleString('pt-BR');

function Big({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line,
                   backgroundColor: colors.panel, gap: 2 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 }}>{n(value)}</Text>
      {!!hint && <Text style={{ color: colors.textDim, fontSize: 12 }}>{hint}</Text>}
    </View>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 30, alignItems: 'center' }}>
      <Text style={{ color: colors.textDim }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: '700' }}>{n(value)}</Text>
    </View>
  );
}

export default function NumerosEquipe() {
  const { profile } = useSession();
  const [crews, setCrews] = useState<{ id: string; name: string }[]>([]);
  const [crew, setCrew] = useState<string | null>(null);
  const [st, setSt] = useState<CrewStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    if (!profile) return;
    db.from('crew_members').select('role, crews(id, name)').eq('user_id', profile.id).eq('status', 'verified')
      .in('role', ['founder', 'admin']).then(({ data }) => {
        const list = ((data ?? []) as unknown as { crews: { id: string; name: string } }[]).map((m) => m.crews);
        setCrews(list);
        setCrew((c) => c ?? list[0]?.id ?? null);
        if (!list.length) setError('Só fundador ou admin de equipe vê os números dela.');
      });
  }, [profile]));

  useFocusEffect(useCallback(() => {
    if (!crew) return;
    setSt(null);
    db.rpc('crew_stats', { p_crew: crew }).then(({ data, error: e }) => {
      if (e) setError(friendlyError(e)); else { setError(null); setSt(data as CrewStats); }
    });
  }, [crew]));

  const max = Math.max(1, ...(st?.joins_14d ?? []).map((d) => d.n));

  return (
    <Screen>
      <Title back="/conta" sub="Só a sua equipe. Atualiza quando você abre a tela.">Números da equipe</Title>
      {crews.length > 1 && <Pills options={crews.map((c) => ({ value: c.id, label: c.name }))} value={crew ?? ''} onChange={setCrew} />}
      <ErrorText>{error}</ErrorText>
      {!st && !error && <ActivityIndicator color={colors.neon} style={{ marginTop: 24 }} />}
      {st && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Big label="Membros verificados" value={st.members.verified} hint={`${n(st.members.pending)} em verificação`} />
            <Big label="Usaram na semana" value={st.members.active_7d} />
            <Big label="Entraram em 30 dias" value={st.members.joined_30d} />
            <Big label="Pedidos esperando" value={st.requests_open} hint="pra entrar na equipe" />
          </View>

          <Label>Gente nova (14 dias)</Label>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 80 }} accessibilityLabel="Entradas por dia nos últimos 14 dias">
              {st.joins_14d.map((d) => (
                <View key={d.day} style={{ flex: 1, height: Math.max(3, (d.n / max) * 76), borderRadius: 4,
                                           backgroundColor: d.n ? colors.neon : colors.line }} />
              ))}
            </View>
          </Card>

          <Label>Últimos 30 dias</Label>
          <Card>
            <Line label="Posts da equipe" value={st.activity_30d.posts} />
            <Line label="Eventos criados" value={st.activity_30d.events} />
            <Line label="Check-ins de presença" value={st.activity_30d.checkins} />
            <Line label="Comboios" value={st.activity_30d.convoys} />
            <Line label="Pedidos de SOS" value={st.activity_30d.sos} />
            <Line label="Eventos que vêm aí" value={st.events_upcoming} />
          </Card>

          <Label>Equipe</Label>
          <Card>
            <Line label="Com carro na garagem" value={st.members.with_car} />
            <Line label="Admins e staff" value={st.members.staff} />
          </Card>

          {st.top_xp.length > 0 && (
            <>
              <Label>Mais XP</Label>
              <Card>
                {st.top_xp.map((m, i) => (
                  <View key={m.username} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 30, alignItems: 'center' }}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{i + 1}. @{m.username}</Text>
                    <Text style={{ color: colors.neon, fontWeight: '700' }}>{n(m.xp)} XP</Text>
                  </View>
                ))}
              </Card>
            </>
          )}
          <Body dim>Ninguém de fora da equipe vê esses números.</Body>
        </>
      )}
    </Screen>
  );
}

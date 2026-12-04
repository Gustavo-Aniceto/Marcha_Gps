// Ranking de um minijogo (da equipe ou geral). `onRows` entrega as linhas pra tela usar (ex.: rival da arrancada).
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Card, Pills } from './ui';
import { useRouter } from 'expo-router';
import { baseGame } from '../lib/gameLayouts.ts';
import { fetchBoard, fetchCrewBoard, GAME_INFO, type BoardRow, type CrewRow, type GameId, type Scope } from '../lib/minijogos';
import { colors, fonts } from '../theme/tokens.ts';

export function GameBoard({ game, title, refreshKey = 0, onRows }: { game: string; title?: string; refreshKey?: number; onRows?: (rows: BoardRow[], scope: Scope) => void }) {
  const router = useRouter();
  const [view, setView] = useState<Scope | 'equipes'>('equipe');
  const scope: Scope = view === 'equipes' ? 'geral' : view;
  const [crews, setCrews] = useState<CrewRow[] | null>(null);
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (view === 'equipes') {
      const c = await fetchCrewBoard(game);
      setCrews(c.rows); setError(c.error ?? null);
      return;
    }
    const r = await fetchBoard(game, scope);
    setRows(r.rows); setError(r.error ?? null); onRows?.(r.rows, scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, view]);
  useEffect(() => { setRows(null); setCrews(null); load(); }, [load, refreshKey]);
  const info = GAME_INFO[baseGame(game)];
  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 17, fontWeight: '800' }}>Ranking · {title ?? info.title}</Text>
      <Pills<Scope | 'equipes'> options={[{ value: 'equipe', label: 'Minha equipe' }, { value: 'geral', label: 'Geral' }, { value: 'equipes', label: 'Equipes' }]} value={view} onChange={setView} />
      {view === 'equipes' ? (
        (view === 'equipes' && crews === null && !error) ? <ActivityIndicator color={colors.neon} /> : error ? <Text style={{ color: colors.textMuted }}>{error}</Text> :
        (crews ?? []).length === 0 ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Nenhuma equipe pontuou ainda. Chame o pessoal da sua equipe!</Text> :
        (crews ?? []).map((c) => (
          <Pressable key={c.crew_id} onPress={() => router.push(`/equipe/${c.crew_id}` as never)} accessibilityRole="button" accessibilityLabel={`Equipe ${c.name}`}
                     style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
            <Text style={{ width: 26, color: c.rank_pos <= 3 ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontWeight: '800' }}>{c.rank_pos}</Text>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color || colors.textMuted }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.is_mine ? colors.neon : colors.text, fontWeight: c.is_mine ? '800' : '600' }} numberOfLines={1}>{c.name}{c.is_mine ? ' (sua)' : ''}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>{c.players} {c.players === 1 ? 'piloto' : 'pilotos'}</Text>
            </View>
            <Text style={{ color: colors.textDim, fontFamily: fonts.mono, fontWeight: '700' }}>{info.unit(c.best)}</Text>
          </Pressable>
        ))
      ) : rows === null ? <ActivityIndicator color={colors.neon} /> : error ? (
        <Text style={{ color: colors.textMuted }}>{error}</Text>
      ) : rows.length === 0 ? (
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>
          {scope === 'equipe' ? 'Ninguém da sua equipe jogou ainda. Faça o primeiro tempo e chame o pessoal!' : 'Ninguém jogou ainda. Seja o primeiro!'}
        </Text>
      ) : rows.map((r) => (
        <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 }}>
          <Text style={{ width: 26, color: r.rank_pos <= 3 ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontWeight: '800' }}>{r.rank_pos}</Text>
          <Text style={{ flex: 1, color: r.is_me ? colors.neon : colors.text, fontWeight: r.is_me ? '800' : '600' }} numberOfLines={1}>
            {r.display_name || `@${r.username}`}{r.is_me ? ' (você)' : ''}
          </Text>
          <Text style={{ color: colors.textDim, fontFamily: fonts.mono, fontWeight: '700' }}>{info.unit(r.best)}</Text>
        </View>
      ))}
    </Card>
  );
}

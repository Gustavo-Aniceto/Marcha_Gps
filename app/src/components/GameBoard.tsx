// Ranking de um minijogo (da equipe ou geral). `onRows` entrega as linhas pra tela usar (ex.: rival da arrancada).
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Card, Pills } from './ui';
import { fetchBoard, GAME_INFO, type BoardRow, type GameId, type Scope } from '../lib/minijogos';
import { colors, fonts } from '../theme/tokens.ts';

export function GameBoard({ game, refreshKey = 0, onRows }: { game: GameId; refreshKey?: number; onRows?: (rows: BoardRow[], scope: Scope) => void }) {
  const [scope, setScope] = useState<Scope>('equipe');
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetchBoard(game, scope);
    setRows(r.rows); setError(r.error ?? null); onRows?.(r.rows, scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, scope]);
  useEffect(() => { setRows(null); load(); }, [load, refreshKey]);
  const info = GAME_INFO[game];
  return (
    <Card style={{ gap: 10 }}>
      <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 17, fontWeight: '800' }}>Ranking · {info.title}</Text>
      <Pills<Scope> options={[{ value: 'equipe', label: 'Minha equipe' }, { value: 'geral', label: 'Geral' }]} value={scope} onChange={setScope} />
      {rows === null ? <ActivityIndicator color={colors.neon} /> : error ? (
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

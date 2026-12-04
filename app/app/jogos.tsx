// Minijogos: seu carro, dois cards ilustrados (Drift e Arrancada) e UM ranking com seletor de jogo e de pista.
// O jogo usa o SEU carro e a potência (cv) da ficha; nada vem do GPS: não premia velocidade na rua.
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Body, Card, Pills, Screen, Title } from '../src/components/ui';
import { CarMarker } from '../src/components/CarMarker';
import { GameBoard } from '../src/components/GameBoard';
import { DragArt, DriftArt } from '../src/components/GameArt';
import { Icon } from '../src/components/Icon';
import { fetchMyBest, GAME_INFO, type GameId } from '../src/lib/minijogos';
import { DRAG_LAYOUTS, gameKey } from '../src/lib/gameLayouts.ts';
import { DRIFT_LAYOUTS } from '../src/lib/driftPhysics.ts';
import { useGameCar } from '../src/lib/useGameCar';
import { useLayout } from '../src/lib/useLayout';
import { colors, fonts } from '../src/theme/tokens.ts';

const GAMES: GameId[] = ['drift', 'arrancada'];
const layoutsOf = (g: GameId) => (g === 'drift' ? DRIFT_LAYOUTS : DRAG_LAYOUTS).map((l) => ({ id: l.id, name: l.name }));

function GameCard({ id, color, best, layoutName, onPlay }: { id: GameId; color: string; best?: number; layoutName: string; onPlay: () => void }) {
  return (
    <Pressable onPress={onPlay} accessibilityRole="button" accessibilityLabel={`Jogar ${GAME_INFO[id].title}`}>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View style={{ height: 140 }}>
          {id === 'drift' ? <DriftArt color={color} /> : <DragArt color={color} />}
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, backgroundColor: '#0B0D10', opacity: 0.6 }} />
          <Text style={{ position: 'absolute', left: 14, bottom: 10, color: '#fff', fontFamily: fonts.display, fontSize: 26, fontWeight: '900', letterSpacing: 0.5 }}>{GAME_INFO[id].title}</Text>
          <View style={{ position: 'absolute', right: 12, bottom: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{layoutName}</Text>
          </View>
        </View>
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={{ color: colors.textDim, fontSize: 13, lineHeight: 18 }}>{GAME_INFO[id].sub}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Seu melhor nessa pista</Text>
              <Text style={{ color: best ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontWeight: '800', fontSize: 16 }}>{best ? GAME_INFO[id].unit(best) : 'ainda sem marca'}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.neon, borderRadius: 999, paddingHorizontal: 18, minHeight: 44 }}>
              <Text style={{ color: '#0B0D10', fontWeight: '900', fontSize: 15 }}>Jogar</Text>
              <Icon name="chevron" size={16} color="#0B0D10" />
            </View>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

export default function Jogos() {
  const router = useRouter();
  const g = useGameCar();
  const [key, setKey] = useState(0);
  const [mine, setMine] = useState<Record<string, number>>({});
  const drift = useLayout('drift');
  const drag = useLayout('arrancada');
  const [rankGame, setRankGame] = useState<GameId>('drift');
  const [rankLayout, setRankLayout] = useState<Record<GameId, string>>({ drift: 'padrao', arrancada: 'padrao' });
  useFocusEffect(React.useCallback(() => { setKey((k) => k + 1); fetchMyBest().then(setMine); }, []));
  const sel: Record<GameId, string> = { drift: drift.layoutId, arrancada: drag.layoutId };
  const nameOf = (id: GameId) => layoutsOf(id).find((l) => l.id === sel[id])?.name ?? '';
  const color = g.car?.color ?? '#B9C0CB';
  const boardKey = gameKey(rankGame, rankLayout[rankGame]);
  const boardLayoutName = layoutsOf(rankGame).find((l) => l.id === rankLayout[rankGame])?.name ?? '';

  return (
    <Screen>
      <Title back="/garagem" sub="Jogue no celular, sem sair de casa">Minijogos</Title>

      {/* seu carro */}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {g.car ? <CarMarker color={color} body={g.car.body_type} tint={g.car.tint} spoiler={g.car.spoiler} size={48} heading={0} /> : <Icon name="car" size={28} color={colors.textMuted} />}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{g.car ? g.car.name : 'Monte o seu carro na Garagem'}</Text>
          <Text style={{ color: colors.textDim, fontSize: 13 }}>
            {g.car ? (g.needsHp ? 'Falta informar os cavalos (o jogo pergunta)' : `${g.hp} cv${g.adjusted ? ' · ajustado no jogo' : ' · da sua ficha'}`) : 'O jogo usa o carro e os cv da sua ficha'}
          </Text>
        </View>
      </Card>

      {GAMES.map((id) => (
        <GameCard key={id} id={id} color={color} layoutName={nameOf(id)} best={mine[gameKey(id, sel[id])]} onPlay={() => router.push(GAME_INFO[id].route as never)} />
      ))}

      {/* ranking único */}
      <Card style={{ gap: 12 }}>
        <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 19, fontWeight: '800' }}>Rankings</Text>
        <Pills<GameId> options={GAMES.map((id) => ({ value: id, label: GAME_INFO[id].title }))} value={rankGame} onChange={setRankGame} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {layoutsOf(rankGame).map((l) => {
            const on = rankLayout[rankGame] === l.id;
            return (
              <Pressable key={l.id} onPress={() => setRankLayout((r) => ({ ...r, [rankGame]: l.id }))} accessibilityRole="button" accessibilityState={{ selected: on }}
                         style={{ paddingHorizontal: 14, minHeight: 36, borderRadius: 999, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.neon : colors.line, backgroundColor: on ? 'rgba(201,238,98,0.14)' : colors.panelAlt }}>
                <Text style={{ color: on ? colors.neon : colors.textDim, fontWeight: '700', fontSize: 13 }}>{l.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <GameBoard game={boardKey} hideTitle bare title={`${GAME_INFO[rankGame].title} · ${boardLayoutName}`} refreshKey={key} />
      </Card>

      <Body dim>O jogo usa o SEU carro e a potência da sua ficha pra dar uma noção de como ele anda. É só diversão: nada disso usa o GPS nem a velocidade real, e cada pista tem o seu ranking.</Body>
    </Screen>
  );
}

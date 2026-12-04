// Minijogos: dois cards com imagem (Drift e Arrancada) que levam pro jogo, e o ranking de cada um.
// O jogo usa o SEU carro e a potência (cv) da ficha; nada vem do GPS: não premia velocidade na rua.
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Body, Card, Screen, Title } from '../src/components/ui';
import { GameBoard } from '../src/components/GameBoard';
import { DragArt, DriftArt } from '../src/components/GameArt';
import { Icon } from '../src/components/Icon';
import { fetchMyBest, GAME_INFO, type GameId } from '../src/lib/minijogos';
import { useGameCar } from '../src/lib/useGameCar';
import { colors, fonts } from '../src/theme/tokens.ts';

export default function Jogos() {
  const router = useRouter();
  const g = useGameCar();
  const [key, setKey] = useState(0);
  const [mine, setMine] = useState<Partial<Record<GameId, number>>>({});
  useFocusEffect(React.useCallback(() => { setKey((k) => k + 1); fetchMyBest().then(setMine); }, []));
  const color = g.car?.color ?? '#B9C0CB';
  return (
    <Screen>
      <Title back="/garagem" sub="Joga no celular, sem sair de casa">Minijogos</Title>
      <Body dim>O jogo usa o SEU carro e a potência (cv) da sua ficha pra dar uma noção de como ele anda. É só diversão: nada disso usa o GPS nem a velocidade real, e vale a sua habilidade.</Body>
      {(['drift', 'arrancada'] as GameId[]).map((id) => (
        <Pressable key={id} onPress={() => router.push(GAME_INFO[id].route as never)} accessibilityRole="button" accessibilityLabel={`Jogar ${GAME_INFO[id].title}`}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <View style={{ height: 150 }}>
              {id === 'drift' ? <DriftArt color={color} /> : <DragArt color={color} />}
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 60, backgroundColor: '#0B0D10', opacity: 0.55 }} />
              <Text style={{ position: 'absolute', left: 14, bottom: 10, color: '#fff', fontFamily: fonts.display, fontSize: 26, fontWeight: '900', letterSpacing: 0.5 }}>
                {GAME_INFO[id].title}
              </Text>
            </View>
            <View style={{ padding: 14, gap: 10 }}>
              <Text style={{ color: colors.textDim, fontSize: 13, lineHeight: 18 }}>{GAME_INFO[id].sub}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>Seu melhor</Text>
                  <Text style={{ color: colors.text, fontFamily: fonts.mono, fontWeight: '800' }}>{mine[id] ? GAME_INFO[id].unit(mine[id]!) : '—'}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.neon, borderRadius: 999, paddingHorizontal: 18, minHeight: 44 }}>
                  <Text style={{ color: '#0B0D10', fontWeight: '900', fontSize: 15 }}>Jogar</Text>
                  <Icon name="chevron" size={16} color="#0B0D10" />
                </View>
              </View>
            </View>
          </Card>
        </Pressable>
      ))}
      <GameBoard game="arrancada" refreshKey={key} />
      <GameBoard game="drift" refreshKey={key} />
    </Screen>
  );
}

// Minijogos: arrancada e drift virtuais, com ranking da equipe. Todo mundo joga com o mesmo carro de teste
// (mede habilidade) e nada vem do GPS: não premia velocidade na rua.
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Body, Card, Screen, Title } from '../src/components/ui';
import { GameBoard } from '../src/components/GameBoard';
import { Icon } from '../src/components/Icon';
import { GAME_INFO, type GameId } from '../src/lib/minijogos';
import { colors, fonts } from '../src/theme/tokens.ts';

export default function Jogos() {
  const router = useRouter();
  const [key, setKey] = useState(0);
  useFocusEffect(React.useCallback(() => { setKey((k) => k + 1); }, []));
  return (
    <Screen>
      <Title back="/garagem" sub="Joga no celular, sem sair de casa">Minijogos</Title>
      <Body dim>O jogo usa o SEU carro e a potência (cv) da sua ficha pra dar uma noção de como ele anda. É só diversão: nada disso usa o GPS nem a velocidade real, e vale a sua habilidade.</Body>
      {(['arrancada', 'drift'] as GameId[]).map((g) => (
        <Pressable key={g} onPress={() => router.push(GAME_INFO[g].route as never)} accessibilityRole="button" accessibilityLabel={`Jogar ${GAME_INFO[g].title}`}>
          <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Icon name={g === 'arrancada' ? 'flag' : 'car'} size={26} color={colors.neon} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 18, fontWeight: '800' }}>{GAME_INFO[g].title}</Text>
              <Text style={{ color: colors.textDim, fontSize: 13, lineHeight: 18 }}>{GAME_INFO[g].sub}</Text>
            </View>
            <Icon name="chevron" size={18} color={colors.textMuted} />
          </Card>
        </Pressable>
      ))}
      <GameBoard game="arrancada" refreshKey={key} />
      <GameBoard game="drift" refreshKey={key} />
    </Screen>
  );
}

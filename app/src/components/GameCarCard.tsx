// Cabeçalho dos minijogos: o carro da pessoa e a potência usada. Sem cv na ficha, pergunta (e grava na ficha).
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, ErrorText, Field } from './ui';
import { CarMarker } from './CarMarker';
import { HP_DEFAULT, HP_MAX } from '../lib/dragRace.ts';
import type { useGameCar } from '../lib/useGameCar';
import { colors, fonts } from '../theme/tokens.ts';

export function GameCarCard({ g }: { g: ReturnType<typeof useGameCar> }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { car } = g;
  if (g.loading) return null;
  if (!car) {
    return <Card><Text style={{ color: colors.textDim, lineHeight: 20 }}>Você ainda não montou o seu carro na Garagem. Monte o carro (aba Carro) e volte pra jogar com ele.</Text></Card>;
  }
  async function save() {
    setBusy(true); setErr(null);
    const e = await g.saveHp(Number(text.replace(/\D/g, '')));
    setBusy(false); if (e) setErr(e);
  }
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <CarMarker color={car.color ?? '#B9C0CB'} body={car.body_type} tint={car.tint} spoiler={car.spoiler} size={54} heading={0} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{car.name}</Text>
          <Text style={{ color: colors.textDim, fontSize: 13 }}>
            {g.needsHp ? 'Quantos cavalos ele tem?' : car.hp != null ? `${g.hp} cv${car.hp > HP_MAX ? ` (no jogo vale até ${HP_MAX})` : ''} · da sua ficha` : `Sem cv na ficha: jogando com ${HP_DEFAULT} cv`}
          </Text>
        </View>
      </View>
      {g.needsHp && (
        <>
          <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19 }}>
            O jogo usa a potência do SEU carro pra dar a noção de como ele anda na arrancada e no drift. Fica salva só na sua ficha; ninguém mais vê.
          </Text>
          <Field label="Potência (cv)" value={text} onChangeText={(v) => setText(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Ex.: 180" />
          <ErrorText>{err}</ErrorText>
          <Button title="Salvar e jogar" onPress={save} loading={busy} disabled={!text} />
          <Pressable onPress={g.skip} accessibilityRole="button"><Text style={{ color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline' }}>Não sei agora, jogar com {HP_DEFAULT} cv</Text></Pressable>
        </>
      )}
    </Card>
  );
}

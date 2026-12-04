// Cabeçalho dos minijogos: o carro da pessoa e a potência usada. Sem cv na ficha, pergunta (e grava na ficha).
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, ErrorText, Field } from './ui';
import { CarMarker } from './CarMarker';
import { HP_DEFAULT, HP_MAX, HP_MIN } from '../lib/dragRace.ts';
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
            {g.needsHp ? 'Quantos cavalos ele tem?' : g.adjusted ? `${g.hp} cv · ajustado só pro jogo (ficha: ${car.hp ?? '—'})` : car.hp != null ? `${g.hp} cv${car.hp > HP_MAX ? ` (no jogo vale até ${HP_MAX})` : ''} · da sua ficha` : `Sem cv na ficha: jogando com ${HP_DEFAULT} cv`}
          </Text>
        </View>
      </View>
      {!g.needsHp && (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>Ajustar potência no jogo (não muda a ficha)</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[-50, -10, 10, 50].map((d) => (
              <Pressable key={d} onPress={() => g.setHpOverride(g.hp + d)} accessibilityRole="button" accessibilityLabel={`${d > 0 ? 'Mais' : 'Menos'} ${Math.abs(d)} cavalos`}
                         style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.line }}>
                <Text style={{ color: colors.text, fontFamily: fonts.mono, fontWeight: '800' }}>{d > 0 ? `+${d}` : d}</Text>
              </Pressable>
            ))}
          </View>
          {g.adjusted && (
            <Pressable onPress={() => g.setHpOverride(null)} accessibilityRole="button">
              <Text style={{ color: colors.neon, textAlign: 'center', fontWeight: '700', fontSize: 13 }}>Voltar pra potência da ficha ({g.baseHp} cv)</Text>
            </Pressable>
          )}
          <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16 }}>Vale de {HP_MIN} a {HP_MAX} cv e muda a arrancada e o drift. Só fica no seu aparelho; o ranking mistura carros, é diversão.</Text>
        </View>
      )}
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

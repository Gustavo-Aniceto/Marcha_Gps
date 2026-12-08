// Histórico de novidades do app (Conta > Novidades).
import React from 'react';
import { Text, View } from 'react-native';
import { Card, Screen, Title } from '../src/components/ui';
import { NovidadeRow } from '../src/components/WhatsNew';
import { useRouter } from 'expo-router';
import { NOVIDADES, dataBR } from '../src/lib/novidades.ts';
import { colors } from '../src/theme/tokens.ts';

export default function Novidades() {
  const router = useRouter();
  return (
    <Screen scroll>
      <Title back="/conta" sub="Tudo que chegou nas últimas atualizações">Novidades</Title>
      {NOVIDADES.map((n) => (
        <Card key={n.id} style={{ gap: 8 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{dataBR(n.date)}</Text>
          <NovidadeRow n={n} onGo={n.link ? () => router.push(n.link as never) : undefined} />
        </Card>
      ))}
      <View style={{ height: 24 }} />
    </Screen>
  );
}

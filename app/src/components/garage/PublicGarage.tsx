// A garagem de outra pessoa (ou a sua, vista de fora): tabuleiro montado + o nome do que já está instalado em cada carro.
// Valores, km e gastos nunca vêm pra cá (a função do banco `public_garage` só entrega isso).
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Card } from '../ui';
import { GarageBoard } from '../GarageBoard';
import { db } from '../../lib/db';
import { colors } from '../../theme/tokens.ts';
import { stageInfo } from '../../lib/carProject.ts';
import type { Floor, GarageItem } from '../../lib/garageBoard.ts';

interface PubCar { id: string; make: string; model: string; year: number | null; color: string; body_type: string; tint: string; spoiler: boolean; neon: string | null; mods: { stage: string; title: string }[] }
interface Pub { floor: Floor; items: { kind: GarageItem['kind']; x: number; y: number; rot: 0 | 1; car_id: string | null }[]; cars: PubCar[] }

export function PublicGarage({ username }: { username: string }) {
  const [g, setG] = useState<Pub | null>(null);
  useEffect(() => {
    let live = true;
    db.rpc('public_garage', { p_username: username }).then(({ data }) => { if (live) setG((data as Pub | null) ?? null); });
    return () => { live = false; };
  }, [username]);
  if (!g || g.items.length === 0) return null;
  const items: GarageItem[] = g.items.map((i, n) => ({ id: `p${n}`, kind: i.kind, x: i.x, y: i.y, rot: i.rot, car_id: i.car_id }));
  const cars = Object.fromEntries(g.cars.map((c) => [c.id, c]));
  const withMods = g.cars.filter((c) => c.mods.length > 0);
  return (
    <Card style={{ padding: 10, gap: 8 }}>
      <Text style={{ color: colors.textDim, fontWeight: '700', paddingHorizontal: 6 }}>Garagem</Text>
      <GarageBoard items={items} floor={g.floor} cars={cars} worker label={`Garagem de @${username}`} />
      {withMods.map((c) => (
        <View key={c.id} style={{ paddingHorizontal: 6, gap: 4 }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{c.make} {c.model}{c.year ? ` · ${c.year}` : ''}</Text>
          {c.mods.map((m, i) => (
            <Text key={`${m.title}${i}`} style={{ color: colors.textDim, fontSize: 13 }}>
              <Text style={{ color: colors.neon }}>• </Text>{m.title}<Text style={{ color: colors.textMuted }}>  {stageInfo(m.stage).label}</Text>
            </Text>
          ))}
        </View>
      ))}
    </Card>
  );
}

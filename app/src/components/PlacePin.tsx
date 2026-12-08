// Pino de Casa e Trabalho no mapa: casinha e maleta em 3D isométrico, com sombra no chão e o nome embaixo.
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Ellipse, Path, Polygon } from 'react-native-svg';
import { colors } from '../theme/tokens.ts';
import { caseShape, houseShape, shade } from '../lib/isoShape.ts';

const W = 64, H = 58;

export function PlacePin({ kind }: { kind: 'casa' | 'trabalho' }) {
  const home = kind === 'casa';
  const house = home ? houseShape([29.5, 29.7], 14.5, colors.neon, '#E8604C', '#2B2118') : null;
  const bag = !home ? caseShape([24.6, 26.2], 19, '#4C8DFF', colors.neon) : null;
  const face = (f: { points: string; fill: string }, k: string) => <Polygon key={k} points={f.points} fill={f.fill} stroke="#0B0D08" strokeOpacity={0.35} strokeWidth={0.8} strokeLinejoin="round" />;
  return (
    // a base do desenho (sombra) fica no ponto do mapa
    <View style={{ alignItems: 'center', transform: [{ translateY: -H / 2 }] }} accessibilityLabel={home ? 'Casa' : 'Trabalho'}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Ellipse cx={32} cy={47} rx={18} ry={5} fill="#000" opacity={0.4} />
        {house && (<>
          {face(house.body.left, 'l')}{face(house.body.right, 'r')}{face(house.door, 'd')}
          {face(house.roofLeft, 'rl')}{face(house.roofGableR, 'rg')}
        </>)}
        {bag && (<>
          {face(bag.body.left, 'l')}{face(bag.body.right, 'r')}{face(bag.body.top, 't')}{face(bag.band, 'b')}{face(bag.lock, 'k')}
          <Path d={bag.handle} stroke={shade('#4C8DFF', 0.5)} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>)}
      </Svg>
      <View style={{ marginTop: -2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: 'rgba(11,13,8,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{home ? 'Casa' : 'Trabalho'}</Text>
      </View>
    </View>
  );
}

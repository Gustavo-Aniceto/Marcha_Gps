// Conta-giros redondo da arrancada: faixa verde (hora de trocar), zona vermelha, ponteiro, marcha no centro e km/h.
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Stop, Text as SvgText, TSpan } from 'react-native-svg';
import { GREEN_ZONE, inGreen } from '../lib/dragRace.ts';
import { colors } from '../theme/tokens.ts';

const CX = 110, CY = 110, A0 = 135, SWEEP = 270;
const rad = (a: number) => (a * Math.PI) / 180;
const pt = (r: number, f: number) => { const a = rad(A0 + SWEEP * f); return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const; };
const arc = (r: number, f1: number, f2: number) => {
  const [x1, y1] = pt(r, f1), [x2, y2] = pt(r, f2);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${(f2 - f1) * SWEEP > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

export function Tacho({ rpm, gear, kmh, limiter, active, size = 240 }: { rpm: number; gear: number; kmh: number; limiter: boolean; active: boolean; size?: number }) {
  const green = active && inGreen(rpm);
  const [nx, ny] = pt(74, rpm);
  const [tx, ty] = pt(74, 0);
  const needle = limiter ? '#FF4D4D' : green ? colors.neon : '#E8EBF0';
  return (
    <View style={{ alignItems: 'center' }} accessibilityLabel={`Conta-giros: ${Math.round(rpm * 9000)} rpm, ${gear}ª marcha, ${kmh} quilômetros por hora`}>
      <Svg width={size} height={size * 0.86} viewBox="0 0 220 190">
        <Defs>
          <RadialGradient id="tface" cx="0.5" cy="0.5" r="0.6">
            <Stop offset="0" stopColor="#1E222B" />
            <Stop offset="1" stopColor="#0E1014" />
          </RadialGradient>
          <LinearGradient id="tnorm" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#6B7385" />
            <Stop offset="1" stopColor="#9AA3B5" />
          </LinearGradient>
        </Defs>
        <Circle cx={CX} cy={CY} r={104} fill="url(#tface)" stroke="#2B303A" strokeWidth={2} />
        <Circle cx={CX} cy={CY} r={98} fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={1} />
        {/* trilha, faixa verde e zona vermelha */}
        <Path d={arc(88, 0, 1)} stroke="#262A33" strokeWidth={9} fill="none" strokeLinecap="round" />
        <Path d={arc(88, 0, GREEN_ZONE[0])} stroke="url(#tnorm)" strokeWidth={5} fill="none" strokeOpacity={0.55} />
        <Path d={arc(88, GREEN_ZONE[0], GREEN_ZONE[1])} stroke="#3DDC84" strokeWidth={9} fill="none" />
        <Path d={arc(88, GREEN_ZONE[1], 1)} stroke="#FF4D4D" strokeWidth={9} fill="none" />
        {/* quanto já subiu */}
        {active && rpm > 0.01 && <Path d={arc(78, 0, Math.min(1, rpm))} stroke={needle} strokeWidth={2} fill="none" strokeOpacity={0.45} />}
        {/* marcas e números (x1000 rpm) */}
        {Array.from({ length: 10 }, (_, i) => {
          const f = i / 9; const [x1, y1] = pt(97, f), [x2, y2] = pt(91.5, f), [lx, ly] = pt(66, f);
          return (
            <G key={i}>
              <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8D95A6" strokeWidth={1.6} />
              <SvgText x={lx} y={ly + 4} fill={f >= GREEN_ZONE[1] ? '#FF8080' : '#B8BFCC'} fontSize={11} fontWeight="700" textAnchor="middle">{i}</SvgText>
            </G>
          );
        })}
        {/* ponteiro */}
        <G>
          <Line x1={CX} y1={CY} x2={active ? nx : tx} y2={active ? ny : ty} stroke={needle} strokeWidth={3.2} strokeLinecap="round" />
          <Circle cx={CX} cy={CY} r={9} fill="#14171D" stroke={needle} strokeWidth={2} />
        </G>
        {/* marcha */}
        <SvgText x={CX} y={CY + 42} fill={green ? colors.neon : '#FFFFFF'} fontSize={34} fontWeight="900" textAnchor="middle">{active ? gear : '–'}</SvgText>
        <SvgText x={CX} y={CY + 54} fill="#7E8696" fontSize={8.5} fontWeight="700" textAnchor="middle">MARCHA</SvgText>
        <SvgText x={CX} y={CY + 78} fill="#FFFFFF" fontSize={20} fontWeight="900" textAnchor="middle">{active ? kmh : 0}<TSpan fill="#7E8696" fontSize={9}> km/h</TSpan></SvgText>
      </Svg>
    </View>
  );
}

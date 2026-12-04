// Imagens dos cards de minijogos (desenhadas em SVG, sem arquivo de foto): drift na arena e largada da arrancada.
import React from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Polyline, RadialGradient, Rect, Stop, Line } from 'react-native-svg';

/** Carrinho visto de cima, deitado de lado pra dar ideia de movimento. */
function Car({ x, y, rot, color, scale = 1 }: { x: number; y: number; rot: number; color: string; scale?: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`}>
      <Rect x={-9} y={-19} width={18} height={38} rx={6} fill={color} />
      <Rect x={-7} y={-8} width={14} height={11} rx={3} fill="#0B0D10" opacity={0.75} />
      <Rect x={-7.5} y={-17} width={4} height={2.4} rx={1} fill="#FFF6C8" />
      <Rect x={3.5} y={-17} width={4} height={2.4} rx={1} fill="#FFF6C8" />
      <Rect x={-7.5} y={15} width={4} height={2.4} rx={1} fill="#FF4D4D" />
      <Rect x={3.5} y={15} width={4} height={2.4} rx={1} fill="#FF4D4D" />
    </G>
  );
}

export function DriftArt({ color = '#B9C0CB', neon = '#C6F24E' }: { color?: string; neon?: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="dg" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2A2F3A" /><Stop offset="1" stopColor="#14161A" /></LinearGradient>
        <RadialGradient id="dsm" cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor="#E8ECF2" stopOpacity="0.55" /><Stop offset="1" stopColor="#E8ECF2" stopOpacity="0" /></RadialGradient>
      </Defs>
      <Rect width="320" height="150" fill="url(#dg)" />
      {/* cones da arena */}
      {[[30, 120], [290, 30], [70, 24], [250, 126]].map(([x, y], i) => (
        <G key={i}><Circle cx={x} cy={y} r={7} fill="#FF8A1F" /><Circle cx={x} cy={y} r={3} fill="#FFE0B8" /></G>
      ))}
      {/* marcas de pneu em curva */}
      <Polyline points="40,128 80,118 120,100 160,86 196,84 222,92" fill="none" stroke="#0B0D10" strokeWidth={5} strokeOpacity={0.7} strokeLinecap="round" />
      <Polyline points="52,134 92,126 130,110 166,98 200,96 226,102" fill="none" stroke="#0B0D10" strokeWidth={5} strokeOpacity={0.55} strokeLinecap="round" />
      {/* fumaça */}
      {[[96, 120, 20], [128, 108, 24], [160, 96, 26], [190, 92, 22]].map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} fill="url(#dsm)" />)}
      <Car x={236} y={80} rot={52} color={color} scale={1.35} />
      <Path d="M248 54 q22 6 30 28" stroke={neon} strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.9} />
    </Svg>
  );
}

export function DragArt({ color = '#B9C0CB', neon = '#C6F24E' }: { color?: string; neon?: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="ag" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#14161A" /><Stop offset="1" stopColor="#262B35" /></LinearGradient>
      </Defs>
      <Rect width="320" height="150" fill="url(#ag)" />
      {/* faixas */}
      <Line x1="0" y1="75" x2="320" y2="75" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={2} strokeDasharray="14 10" />
      {/* chegada quadriculada */}
      {Array.from({ length: 12 }, (_, i) => (
        <Rect key={i} x={296 + (i % 2) * 12} y={Math.floor(i / 2) * 25} width={12} height={25} fill={(i + Math.floor(i / 2)) % 2 === 0 ? '#F2F2F2' : '#14161A'} />
      ))}
      {/* rastro de velocidade */}
      {[[40, 40], [20, 52], [60, 34]].map(([x, y], i) => <Line key={i} x1={x} y1={y} x2={x + 90} y2={y} stroke={neon} strokeOpacity={0.3} strokeWidth={2} strokeLinecap="round" />)}
      {[[30, 108], [10, 98], [50, 116]].map(([x, y], i) => <Line key={i} x1={x} y1={y} x2={x + 70} y2={y} stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={2} strokeLinecap="round" />)}
      <Car x={208} y={38} rot={90} color={color} scale={1.3} />
      <G opacity={0.55}><Car x={170} y={112} rot={90} color={color} scale={1.3} /></G>
      {/* árvore de luzes */}
      <Rect x={14} y={54} width={18} height={44} rx={5} fill="#0B0D10" />
      {['#FF4D4D', '#FFB020', '#3DDC84'].map((c, i) => <Circle key={i} cx={23} cy={65 + i * 12} r={4.2} fill={c} />)}
    </Svg>
  );
}

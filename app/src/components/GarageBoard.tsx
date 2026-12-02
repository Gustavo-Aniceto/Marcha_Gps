// A oficina em isométrico: tabuleiro 10x10 com piso, paredes, elevador, ferramentas e o carro da pessoa dentro.
// Tudo é SVG (funciona no navegador e no app). O carro é o mesmo desenho do mapa, "deitado" no chão por uma matriz.
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Ellipse, G, Line, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { carParts, type Part } from '../lib/carDrawing.ts';
import { shade } from '../lib/carBodies.ts';
import {
  BOARD, FLOORS, GEOM, VIEW, carMatrix, cellsOf, drawOrder, project, tilePoints, type Floor, type GarageItem,
} from '../lib/garageBoard.ts';
import { colors } from '../theme/tokens.ts';

export interface BoardCar { color: string; body_type?: string | null; tint?: string | null; spoiler?: boolean | null; neon?: string | null }

const NEON: Record<string, string> = { verde: '#C6FF3D', azul: '#3FA0FF', roxo: '#B36BFF' };
const f1 = (n: number) => Math.round(n * 10) / 10;
const pts = (ps: { x: number; y: number }[]) => ps.map((p) => `${f1(p.x)},${f1(p.y)}`).join(' ');

interface Tone { top: string; left: string; right: string }
const tone = (base: string): Tone => ({ top: shade(base, 0.14), left: shade(base, -0.22), right: shade(base, -0.4) });

/** Caixa em pé no chão: (bx,by) canto, w ao longo do x, d ao longo do y, h pra cima (px), z0 = altura da base. */
function Box({ bx, by, w, d, h, z0 = 0, c }: { bx: number; by: number; w: number; d: number; h: number; z0?: number; c: Tone }) {
  const P = (x: number, y: number, z: number) => project(x, y, z);
  const t = z0 + h;
  return (
    <G>
      <Polygon points={pts([P(bx, by + d, z0), P(bx + w, by + d, z0), P(bx + w, by + d, t), P(bx, by + d, t)])} fill={c.left} />
      <Polygon points={pts([P(bx + w, by, z0), P(bx + w, by + d, z0), P(bx + w, by + d, t), P(bx + w, by, t)])} fill={c.right} />
      <Polygon points={pts([P(bx, by, t), P(bx + w, by, t), P(bx + w, by + d, t), P(bx, by + d, t)])} fill={c.top} />
    </G>
  );
}

/** Cilindro (pneu): centro no chão (bx,by), raio em casas. */
function Cyl({ bx, by, r, h, z0 = 0, c, ring }: { bx: number; by: number; r: number; h: number; z0?: number; c: string; ring?: string }) {
  const p = project(bx, by, z0), q = project(bx, by, z0 + h);
  const rx = r * GEOM.hw * 1.0, ry = r * GEOM.hh * 1.0;
  return (
    <G>
      <Rect x={f1(p.x - rx)} y={f1(q.y)} width={f1(rx * 2)} height={f1(p.y - q.y)} fill={shade(c, -0.25)} />
      <Ellipse cx={f1(p.x)} cy={f1(p.y)} rx={f1(rx)} ry={f1(ry)} fill={shade(c, -0.25)} />
      <Ellipse cx={f1(q.x)} cy={f1(q.y)} rx={f1(rx)} ry={f1(ry)} fill={c} />
      {ring && <Ellipse cx={f1(q.x)} cy={f1(q.y)} rx={f1(rx * 0.55)} ry={f1(ry * 0.55)} fill={ring} />}
    </G>
  );
}

const RED = tone('#C8362B'), GRAY = tone('#8C939E'), DARK = tone('#2B2F38'), YELLOW = tone('#F2B705'), WOOD = tone('#B07A3C'),
      WHITE = tone('#E4E7EC'), BROWN = tone('#6B4A2B'), STEEL = tone('#5C6572');

/** Elevador de dois postes. `lbox` mapeia (ao longo, atravessado) pro x/y do tabuleiro conforme o giro. */
function Lift({ it }: { it: GarageItem }) {
  const r0 = it.rot === 0;
  const lbox = (u: number, v: number, du: number, dv: number, h: number, z0: number, c: Tone, key: string) =>
    r0 ? <Box key={key} bx={it.x + u} by={it.y + v} w={du} d={dv} h={h} z0={z0} c={c} />
       : <Box key={key} bx={it.x + v} by={it.y + u} w={dv} d={du} h={h} z0={z0} c={c} />;
  return (
    <G>
      {lbox(0.05, 0.1, 1.9, 0.8, 2, 0, STEEL, 'base')}
      {lbox(0.12, 0.08, 0.14, 0.14, 62, 0, GRAY, 'p1')}
      {lbox(1.74, 0.08, 0.14, 0.14, 62, 0, GRAY, 'p2')}
      {lbox(0.12, 0.08, 1.76, 0.1, 5, 58, STEEL, 'viga')}
      {lbox(0.2, 0.2, 1.6, 0.14, 4, 12, YELLOW, 'trilho1')}
      {lbox(0.2, 0.66, 1.6, 0.14, 4, 12, YELLOW, 'trilho2')}
    </G>
  );
}

function Thing({ it }: { it: GarageItem }) {
  const x = it.x, y = it.y;
  switch (it.kind) {
    case 'toolbox':
      return (<G>
        <Box bx={x + 0.14} by={y + 0.14} w={0.72} d={0.72} h={22} c={RED} />
        <Box bx={x + 0.14} by={y + 0.14} w={0.72} d={0.72} h={3} z0={22} c={GRAY} />
        <Box bx={x + 0.28} by={y + 0.86} w={0.44} d={0.02} h={3} z0={14} c={GRAY} />
        <Box bx={x + 0.86} by={y + 0.28} w={0.02} d={0.44} h={3} z0={6} c={GRAY} />
      </G>);
    case 'tires':
      return (<G>
        {[0, 8, 16].map((z) => <Cyl key={z} bx={x + 0.5} by={y + 0.5} r={0.36} h={7} z0={z} c="#1A1C22" ring="#3A3F4A" />)}
      </G>);
    case 'parts':
      return (<G>
        <Box bx={x + 0.1} by={y + 0.1} w={0.5} d={0.5} h={12} c={WOOD} />
        <Box bx={x + 0.45} by={y + 0.4} w={0.45} d={0.5} h={9} c={tone('#8E5F2A')} />
        <Box bx={x + 0.2} by={y + 0.2} w={0.3} d={0.3} h={6} z0={12} c={GRAY} />
      </G>);
    case 'shelf':
      return (<G>
        <Box bx={x + 0.1} by={y + 0.3} w={0.8} d={0.4} h={46} c={DARK} />
        {[10, 24, 38].map((z) => <Box key={z} bx={x + 0.16} by={y + 0.5} w={0.68} d={0.2} h={2} z0={z} c={STEEL} />)}
        <Box bx={x + 0.22} by={y + 0.52} w={0.16} d={0.16} h={7} z0={12} c={YELLOW} />
        <Box bx={x + 0.52} by={y + 0.52} w={0.2} d={0.16} h={7} z0={26} c={RED} />
        <Box bx={x + 0.3} by={y + 0.52} w={0.2} d={0.16} h={6} z0={40} c={GRAY} />
      </G>);
    case 'fridge':
      return (<G>
        <Box bx={x + 0.16} by={y + 0.16} w={0.68} d={0.68} h={48} c={WHITE} />
        <Box bx={x + 0.78} by={y + 0.74} w={0.04} d={0.04} h={16} z0={22} c={GRAY} />
      </G>);
    case 'neon': {
      const c = project(x + 0.5, y + 0.5, 0);
      return (<G>
        <Ellipse cx={f1(c.x)} cy={f1(c.y)} rx={26} ry={13} fill="#C6FF3D" opacity={0.16} />
        <Box bx={x + 0.46} by={y + 0.1} w={0.08} d={0.8} h={40} z0={0} c={DARK} />
        <Box bx={x + 0.5} by={y + 0.2} w={0.03} d={0.6} h={30} z0={6} c={{ top: '#C6FF3D', left: '#C6FF3D', right: '#9BD92B' }} />
      </G>);
    }
    case 'flag':
      return (<G>
        <Box bx={x + 0.46} by={y + 0.46} w={0.08} d={0.08} h={64} c={GRAY} />
        <Polygon points={pts([project(x + 0.54, y + 0.5, 62), project(x + 0.54, y + 1, 56), project(x + 0.54, y + 0.5, 44)])} fill="#C6FF3D" />
      </G>);
    case 'plant':
      return (<G>
        <Box bx={x + 0.3} by={y + 0.3} w={0.4} d={0.4} h={10} c={BROWN} />
        <Cyl bx={x + 0.5} by={y + 0.5} r={0.3} h={12} z0={10} c="#2F8F4E" />
        <Cyl bx={x + 0.5} by={y + 0.5} r={0.2} h={10} z0={22} c="#3FB566" />
      </G>);
    default:
      return null;
  }
}

/** O carro deitado em cima das 2 casas (e levantado quando está no elevador). */
function CarOnBoard({ it, car, onLift }: { it: GarageItem; car: BoardCar; onLift: boolean }) {
  const parts = useMemo(() => carParts({ body: car.body_type, color: car.color, tint: car.tint, spoiler: car.spoiler }), [car]);
  const lift = onLift ? 16 : 0;
  const body = parts[5] && parts[5].t === 'rect' ? parts[5] : null;
  const sideColor = shade(car.color, -0.45);
  const m = (z: number) => carMatrix(it, lift + z).join(' ');
  const glow = car.neon ? NEON[car.neon] : null;
  const mid = project(it.x + (it.rot === 0 ? 1 : 0.5), it.y + (it.rot === 0 ? 0.5 : 1), 0);
  return (
    <G>
      {/* sombra no chão (fica no chão mesmo com o carro no elevador) */}
      <Ellipse cx={f1(mid.x)} cy={f1(mid.y + 2)} rx={46} ry={20} fill="#000" opacity={onLift ? 0.4 : 0.28} />
      {glow && <Ellipse cx={f1(mid.x)} cy={f1(mid.y)} rx={50} ry={24} fill={glow} opacity={0.28} />}
      <G transform={`matrix(${m(0)})`}>
        {parts.slice(1, 5).map((p, i) => p.t === 'rect' ? <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} fill={p.fill} /> : null)}
      </G>
      {/* "paredes" do carro: a carroceria repetida, subindo, dá volume */}
      {body && body.t === 'rect' && [1, 2, 3, 4, 5, 6, 7].map((z) => (
        <G key={z} transform={`matrix(${m(z)})`}>
          <Rect x={body.x} y={body.y} width={body.w} height={body.h} rx={body.rx} fill={sideColor} />
        </G>
      ))}
      <G transform={`matrix(${m(8)})`}>
        {parts.slice(5).map((p, i) => <PartEl key={i} p={p} />)}
      </G>
    </G>
  );
}

function PartEl({ p }: { p: Part }) {
  const common = { fill: 'fill' in p ? p.fill : undefined, opacity: p.opacity, stroke: 'stroke' in p ? p.stroke : undefined, strokeWidth: 'sw' in p ? p.sw : undefined };
  switch (p.t) {
    case 'rect': return <Rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} {...common} />;
    case 'ellipse': return <Ellipse cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} {...common} />;
    case 'path': return <Path d={p.d} {...common} />;
    case 'line': return <Line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.stroke} strokeWidth={p.sw} opacity={p.opacity} strokeLinecap="round" />;
  }
}

export function GarageBoard({
  items, floor, cars, selectedId, editable, onTapCell, onTapItem, label,
}: {
  items: GarageItem[]; floor: Floor; cars: Record<string, BoardCar>; selectedId?: string | null; editable?: boolean;
  onTapCell?: (x: number, y: number) => void; onTapItem?: (it: GarageItem) => void; label?: string;
}) {
  const [w, setW] = useState(340);
  const fl = FLOORS.find((x) => x.id === floor) ?? FLOORS[0];
  const ordered = useMemo(() => drawOrder(items), [items]);
  const lifts = useMemo(() => items.filter((i) => i.kind === 'lift'), [items]);
  const onLift = (car: GarageItem) => lifts.some((l) => cellsOf(l).some(([lx, ly]) => cellsOf(car).some(([cx, cy]) => cx === lx && cy === ly)));
  const sel = selectedId ? items.find((i) => i.id === selectedId) : null;
  const H = 46, T = 9;
  const P = project;
  const tiles: React.ReactNode[] = [];
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) {
    tiles.push(
      <Polygon key={`${x},${y}`} points={tilePoints(x, y)} fill={(x + y) % 2 === 0 ? fl.a : fl.b}
               stroke="rgba(255,255,255,0.06)" strokeWidth={0.6} onPress={editable && onTapCell ? () => onTapCell(x, y) : undefined} />,
    );
  }
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(Math.max(200, Math.round(e.nativeEvent.layout.width)))} style={{ width: '100%' }}>
      <Svg width={w} height={Math.round((w * VIEW.h) / VIEW.w)} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} accessibilityLabel={label ?? 'Garagem em 3D'}>
        <Defs>
          <RadialGradient id="gbglow" cx="50%" cy="60%" r="60%">
            <Stop offset="0" stopColor="#C6FF3D" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#C6FF3D" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={VIEW.w} height={VIEW.h} fill="url(#gbglow)" />
        {/* paredes de trás */}
        <Polygon points={pts([P(0, 0, 0), P(0, BOARD, 0), P(0, BOARD, H), P(0, 0, H)])} fill="#1D2027" />
        <Polygon points={pts([P(0, 0, 0), P(BOARD, 0, 0), P(BOARD, 0, H), P(0, 0, H)])} fill="#262A33" />
        <Polygon points={pts([P(0, 0, H), P(0, BOARD, H), P(0, BOARD, H + 3), P(0, 0, H + 3)])} fill="#C6FF3D" opacity={0.7} />
        <Polygon points={pts([P(0, 0, H), P(BOARD, 0, H), P(BOARD, 0, H + 3), P(0, 0, H + 3)])} fill="#C6FF3D" opacity={0.7} />
        {/* espessura do piso */}
        <Polygon points={pts([P(0, BOARD, 0), P(BOARD, BOARD, 0), P(BOARD, BOARD, -T), P(0, BOARD, -T)])} fill="#14161B" />
        <Polygon points={pts([P(BOARD, 0, 0), P(BOARD, BOARD, 0), P(BOARD, BOARD, -T), P(BOARD, 0, -T)])} fill="#0D0F13" />
        {tiles}
        {sel && cellsOf(sel).map(([x, y]) => (
          <Polygon key={`s${x},${y}`} points={tilePoints(x, y)} fill="rgba(198,255,61,0.22)" stroke={colors.neon} strokeWidth={1.6} />
        ))}
        {ordered.map((it) => {
          const car = it.kind === 'car' && it.car_id ? cars[it.car_id] : null;
          const body = it.kind === 'car' ? (car ? <CarOnBoard it={it} car={car} onLift={onLift(it)} /> : null)
                     : it.kind === 'lift' ? <Lift it={it} /> : <Thing it={it} />;
          return (
            <G key={it.id} onPress={onTapItem ? () => onTapItem(it) : undefined}>
              {body}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

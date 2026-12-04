// A oficina em isométrico: tabuleiro 10x10 com piso, paredes, elevador, ferramentas e o carro da pessoa dentro.
// Tudo é SVG (funciona no navegador e no app). O carro é o mesmo desenho do mapa, "deitado" no chão por uma matriz.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { carParts, type Part } from '../lib/carDrawing.ts';
import { shade } from '../lib/carBodies.ts';
import {
  BOARD, FLOORS, GEOM, VIEW, carMatrix, cellsOf, drawOrder, project, tilePoints, type Floor, type GarageItem,
} from '../lib/garageBoard.ts';
import { colors } from '../theme/tokens.ts';
import { advance, newWorker, type Worker } from '../lib/garageWorker.ts';
import { specFromCar } from '../lib/car3dTypes.ts';
import { useGarageCarImage } from '../lib/garageCar3d';
import { GarageCarImage } from './GarageCarImage';

export interface BoardCar {
  color: string; body_type?: string | null; tint?: string | null; spoiler?: boolean | null; neon?: string | null;
  // pra o carro 3D reconhecer marca/modelo/ano (opcionais)
  make?: string | null; model?: string | null; year?: number | string | null; fipe_version?: string | null; version?: string | null;
  rim?: number | null; ride_height_cm?: number | null; camber_deg?: number | string | null; wheel_position?: string | null;
}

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
      <Polygon points={pts([P(bx, by, t), P(bx + w, by, t), P(bx + w, by + d, t), P(bx, by + d, t)])} fill={c.top}
               stroke="rgba(255,255,255,0.22)" strokeWidth={0.5} strokeLinejoin="round" />
      {h > 6 && <Line x1={f1(P(bx + w, by + d, z0).x)} y1={f1(P(bx + w, by + d, z0).y)} x2={f1(P(bx + w, by + d, t).x)} y2={f1(P(bx + w, by + d, t).y)} stroke="rgba(255,255,255,0.16)" strokeWidth={0.6} />}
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

/** Elevador 2x2 de quatro postes com dois trilhos amarelos (pra onde o carro aponta). `lbox` mapeia (ao longo, atravessado) pro x/y do tabuleiro. */
function Lift({ it, front }: { it: GarageItem; front?: boolean }) {
  const r0 = it.rot === 0;
  const lbox = (u: number, v: number, du: number, dv: number, h: number, z0: number, c: Tone, key: string) =>
    r0 ? <Box key={key} bx={it.x + u} by={it.y + v} w={du} d={dv} h={h} z0={z0} c={c} />
       : <Box key={key} bx={it.x + v} by={it.y + u} w={dv} d={du} h={h} z0={z0} c={c} />;
  return (
    // a parte de trás (base, trilhos, poste e viga do fundo) vem antes do carro; a da frente, depois
    front ? (
      <G>
        {lbox(1.74, 0.12, 0.14, 0.14, 62, 0, GRAY, 'p2')}
        {lbox(0.12, 1.74, 0.14, 0.14, 62, 0, GRAY, 'p3')}
        {lbox(1.74, 1.74, 0.14, 0.14, 62, 0, GRAY, 'p4')}
        {lbox(0.12, 1.78, 1.76, 0.1, 5, 58, STEEL, 'viga2')}
      </G>
    ) : (
      <G>
        {lbox(0.06, 0.06, 1.88, 1.88, 2, 0, STEEL, 'base')}
        {lbox(0.12, 0.12, 0.14, 0.14, 62, 0, GRAY, 'p1')}
        {lbox(0.12, 0.12, 1.76, 0.1, 5, 58, STEEL, 'viga1')}
        {lbox(0.24, 0.32, 1.52, 0.28, 4, 12, YELLOW, 'trilho1')}
        {lbox(0.24, 1.4, 1.52, 0.28, 4, 12, YELLOW, 'trilho2')}
      </G>
    )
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
        <Ellipse cx={f1(c.x)} cy={f1(c.y)} rx={40} ry={20} fill="url(#ng-C6FF3D)" />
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
  const m = (z: number) => carMatrix(it, lift + z).join(' ');
  const glow = car.neon ? NEON[car.neon] : null;
  const mid = project(it.x + 1, it.y + 1, 0);
  const gid = `cg${it.id}`;
  const img = useGarageCarImage(specFromCar(car), it.rot);
  // faróis (frente) e lanternas (trás) acendem no chão: um feixe de luz suave
  const fx = it.rot === 0 ? 1 : 0, fy = it.rot === 0 ? 0 : 1;
  const beam = (d: number, w: number, color: string, op: number) => {
    const px = -fy, py = fx;
    const l1 = project(it.x + 1 + fx * d + px * w, it.y + 1 + fy * d + py * w, 0), r1 = project(it.x + 1 + fx * d - px * w, it.y + 1 + fy * d - py * w, 0);
    const l2 = project(it.x + 1 + fx * (d + 1.1 * Math.sign(d)) + px * w * 2, it.y + 1 + fy * (d + 1.1 * Math.sign(d)) + py * w * 2, 0);
    const r2 = project(it.x + 1 + fx * (d + 1.1 * Math.sign(d)) - px * w * 2, it.y + 1 + fy * (d + 1.1 * Math.sign(d)) - py * w * 2, 0);
    return <Polygon points={pts([l1, l2, r2, r1])} fill={color} opacity={op} />;
  };
  return (
    <G>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={shade(car.color, 0.28)} />
          <Stop offset="0.5" stopColor={car.color} />
          <Stop offset="1" stopColor={shade(car.color, -0.3)} />
        </LinearGradient>
      </Defs>
      {/* sombra no chão (fica no chão mesmo com o carro no elevador) */}
      <Ellipse cx={f1(mid.x)} cy={f1(mid.y + 2)} rx={74} ry={34} fill="#000" opacity={(onLift ? 0.4 : 0.28) * (img ? 0.6 : 1)} />
      {glow && <Ellipse cx={f1(mid.x)} cy={f1(mid.y)} rx={90} ry={42} fill={`url(#ng-${glow.slice(1)})`} />}
      {beam(1.0, 0.16, '#FFF3C4', 0.16)}
      {beam(-1.0, 0.18, '#FF3B3B', 0.1)}
      {img && <GarageCarImage href={img} cx={f1(mid.x)} cy={f1(mid.y - lift)} />}
      {!img && <G transform={`matrix(${m(0)})`}>
        {parts.slice(1, 5).map((p, i) => p.t === 'rect' ? <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} fill={p.fill} /> : null)}
      </G>}
      {/* "paredes" do carro: a carroceria repetida, subindo, dá volume (mais escura embaixo, mais clara em cima) */}
      {!img && body && body.t === 'rect' && [1, 2, 3, 4, 5, 6, 7].map((z) => (
        <G key={z} transform={`matrix(${m(z)})`}>
          <Rect x={body.x} y={body.y} width={body.w} height={body.h} rx={body.rx} fill={shade(car.color, -0.6 + z * 0.05)} />
        </G>
      ))}
      {!img && <G transform={`matrix(${m(8)})`}>
        {parts.slice(5).map((p, i) => <PartEl key={i} p={i === 0 && p.t === 'rect' ? { ...p, fill: `url(#${gid})` } : p} />)}
      </G>}
    </G>
  );
}

/** O mecânico: boneco de caixinhas (mesmo estilo das peças), com perna andando e braço trabalhando. */
function Mechanic({ w }: { w: Worker }) {
  const [fx, fy] = w.face;
  const px = -fy, py = fx; // perpendicular: lado do braço
  const walking = w.path.length > 0;
  const swing = walking ? Math.sin(w.t * 9) : 0;
  const work = !walking && w.action ? Math.sin(w.t * 7) : 0;
  const SKIN = tone('#E0AC82'), SHIRT = tone('#3FA0FF'), PANTS = tone('#3A4150'), CAP = tone('#C6FF3D'), BOOT = tone('#14161B');
  const { x, y } = w;
  const bob = walking ? Math.abs(Math.sin(w.t * 9)) * 1.2 : 0;
  const sh = project(x, y, 0);
  const arm = (side: 1 | -1) => {
    // andando: braço balança ao contrário da perna; trabalhando: braço pra frente mexendo
    const ext = !walking && w.action ? 0.16 + work * 0.05 * side : -swing * 0.07 * side;
    const lift = !walking && w.action ? 17 + work * 3 : 13;
    return <Box key={`a${side}`} bx={x + px * 0.17 * side + fx * ext - 0.035} by={y + py * 0.17 * side + fy * ext - 0.035} w={0.07} d={0.07} h={11} z0={lift - 4 + bob} c={SKIN} />;
  };
  const leg = (side: 1 | -1) => (
    <G key={`l${side}`}>
      <Box bx={x + px * 0.07 * side + fx * swing * 0.1 * side - 0.045} by={y + py * 0.07 * side + fy * swing * 0.1 * side - 0.045} w={0.09} d={0.09} h={11} z0={3} c={PANTS} />
      <Box bx={x + px * 0.07 * side + fx * swing * 0.1 * side - 0.05} by={y + py * 0.07 * side + fy * swing * 0.1 * side - 0.05} w={0.1} d={0.1} h={3} z0={0} c={BOOT} />
    </G>
  );
  const prop = !walking && w.action === 'polir' ? <Box bx={x + fx * 0.3 - 0.05} by={y + fy * 0.3 - 0.05} w={0.1} d={0.1} h={3} z0={16 + work * 3} c={tone('#E4E7EC')} />
    : !walking && w.action === 'ferramenta' ? <Box bx={x + fx * 0.3 - 0.03} by={y + fy * 0.3 - 0.03} w={0.06} d={0.06} h={8} z0={14 + work * 2} c={tone('#8C939E')} /> : null;
  return (
    <G>
      <Ellipse cx={f1(sh.x)} cy={f1(sh.y + 1)} rx={9} ry={4.5} fill="#000" opacity={0.3} />
      {leg(1)}{leg(-1)}
      <Box bx={x - 0.11} by={y - 0.11} w={0.22} d={0.22} h={15} z0={13 + bob} c={SHIRT} />
      {arm(1)}{arm(-1)}
      <Box bx={x - 0.1} by={y - 0.1} w={0.2} d={0.2} h={10} z0={28 + bob} c={SKIN} />
      <Box bx={x - 0.11} by={y - 0.11} w={0.22} d={0.22} h={4} z0={37 + bob} c={CAP} />
      <Box bx={x + fx * 0.14 - 0.06} by={y + fy * 0.14 - 0.06} w={0.12} d={0.12} h={2} z0={37 + bob} c={CAP} />
      {prop}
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
  items, floor, cars, selectedId, editable, onTapCell, onTapItem, label, worker,
}: {
  items: GarageItem[]; floor: Floor; cars: Record<string, BoardCar>; selectedId?: string | null; editable?: boolean;
  onTapCell?: (x: number, y: number) => void; onTapItem?: (it: GarageItem) => void; label?: string;
  /** mostra o mecânico andando e mexendo nas peças (some na edição) */
  worker?: boolean;
}) {
  const [w, setW] = useState(340);
  const wk = useRef<Worker | null>(null);
  const [, setTick] = useState(0);
  const itemsKey = items.map((i) => `${i.kind}${i.x}${i.y}${i.rot}`).sort().join('|');
  const showWorker = !!worker && !editable && items.length > 0;
  useEffect(() => {
    if (!showWorker) { wk.current = null; return; }
    wk.current = newWorker(items);
    const reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !wk.current) { setTick((n) => n + 1); return; }
    let raf = 0, last = Date.now(), lastDraw = 0, alive = true;
    const loop = () => {
      if (!alive) return;
      const now = Date.now(), dt = (now - last) / 1000; last = now;
      if (wk.current && !(typeof document !== 'undefined' && document.hidden)) {
        wk.current = advance(wk.current, dt, items, Math.random);
        if (now - lastDraw > 40) { lastDraw = now; setTick((n) => n + 1); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showWorker, itemsKey]);
  const fl = FLOORS.find((x) => x.id === floor) ?? FLOORS[0];
  const H = 46, T = 9;
  const sel = selectedId ? items.find((i) => i.id === selectedId) : null;
  const P = project;
  const ordered = useMemo(() => drawOrder(items), [items]);
  const lifts = useMemo(() => items.filter((i) => i.kind === 'lift'), [items]);
  const onLift = (car: GarageItem) => lifts.some((l) => cellsOf(l).some(([lx, ly]) => cellsOf(car).some(([cx, cy]) => cx === lx && cy === ly)));
  const wnow = showWorker ? wk.current : null;
  // o mecânico entra na ordem de desenho pela profundidade (x+y), igual às peças (ver `drawOrder`)
  const depthOf = (i: GarageItem) => Math.max(...cellsOf(i).map(([x, y]) => x + y)) * 10 + (i.kind === 'lift' ? 0 : i.kind === 'car' ? 2 : 1);
  type Layer = { d: number; it?: GarageItem; front?: boolean; mech?: Worker };
  const layers: Layer[] = ordered.flatMap((it): Layer[] => {
    const d = depthOf(it);
    return it.kind === 'lift' ? [{ d, it }, { d: d + 3, it, front: true }] : [{ d, it }];
  });
  if (wnow) layers.push({ d: (wnow.x + wnow.y - 1) * 10 + 4, mech: wnow });
  layers.sort((p, q) => p.d - q.d);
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
          <LinearGradient id="gbwallL" x1="0" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor="#171A20" /><Stop offset="1" stopColor="#262B34" />
          </LinearGradient>
          <LinearGradient id="gbwallR" x1="0" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor="#1E222A" /><Stop offset="1" stopColor="#30353F" />
          </LinearGradient>
          <LinearGradient id="gbsheen" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.09} /><Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.18} />
          </LinearGradient>
          {Object.values(NEON).concat('#C6FF3D').filter((v, i, a) => a.indexOf(v) === i).map((c) => (
            <RadialGradient key={c} id={`ng-${c.slice(1)}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={c} stopOpacity={0.5} /><Stop offset="0.6" stopColor={c} stopOpacity={0.16} /><Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
          <RadialGradient id="gbglow" cx="50%" cy="60%" r="60%">
            <Stop offset="0" stopColor="#C6FF3D" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#C6FF3D" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={VIEW.w} height={VIEW.h} fill="url(#gbglow)" />
        {/* paredes de trás: degradê (mais claro em cima), faixa escura embaixo e juntas de painel a cada casa */}
        <Polygon points={pts([P(0, 0, 0), P(0, BOARD, 0), P(0, BOARD, H), P(0, 0, H)])} fill="url(#gbwallL)" />
        <Polygon points={pts([P(0, 0, 0), P(BOARD, 0, 0), P(BOARD, 0, H), P(0, 0, H)])} fill="url(#gbwallR)" />
        <Polygon points={pts([P(0, 0, 0), P(0, BOARD, 0), P(0, BOARD, 9), P(0, 0, 9)])} fill="rgba(0,0,0,0.28)" />
        <Polygon points={pts([P(0, 0, 0), P(BOARD, 0, 0), P(BOARD, 0, 9), P(0, 0, 9)])} fill="rgba(0,0,0,0.28)" />
        {Array.from({ length: BOARD + 1 }, (_, i) => (
          <G key={`j${i}`}>
            <Line x1={f1(P(0, i, 0).x)} y1={f1(P(0, i, 0).y)} x2={f1(P(0, i, H).x)} y2={f1(P(0, i, H).y)} stroke="rgba(255,255,255,0.05)" strokeWidth={0.7} />
            <Line x1={f1(P(i, 0, 0).x)} y1={f1(P(i, 0, 0).y)} x2={f1(P(i, 0, H).x)} y2={f1(P(i, 0, H).y)} stroke="rgba(255,255,255,0.05)" strokeWidth={0.7} />
          </G>
        ))}
        <Polygon points={pts([P(0, 0, H), P(0, BOARD, H), P(0, BOARD, H + 3), P(0, 0, H + 3)])} fill="#C6FF3D" opacity={0.7} />
        <Polygon points={pts([P(0, 0, H), P(BOARD, 0, H), P(BOARD, 0, H + 3), P(0, 0, H + 3)])} fill="#C6FF3D" opacity={0.7} />
        {/* espessura do piso */}
        <Polygon points={pts([P(0, BOARD, 0), P(BOARD, BOARD, 0), P(BOARD, BOARD, -T), P(0, BOARD, -T)])} fill="#14161B" />
        <Polygon points={pts([P(BOARD, 0, 0), P(BOARD, BOARD, 0), P(BOARD, BOARD, -T), P(BOARD, 0, -T)])} fill="#0D0F13" />
        {tiles}
        {/* brilho do piso encerado: claro no fundo, escuro na frente */}
        <Polygon points={pts([P(0, 0, 0), P(BOARD, 0, 0), P(BOARD, BOARD, 0), P(0, BOARD, 0)])} fill="url(#gbsheen)" pointerEvents="none" />
        {/* faixa de segurança amarela em volta de cada elevador */}
        {items.filter((i) => i.kind === 'lift').map((l) => (
          <Polygon key={`sf${l.id}`} pointerEvents="none" points={pts([P(l.x - 0.08, l.y - 0.08, 0), P(l.x + 2.08, l.y - 0.08, 0), P(l.x + 2.08, l.y + 2.08, 0), P(l.x - 0.08, l.y + 2.08, 0)])}
                   fill="none" stroke="#F2B705" strokeWidth={1.4} strokeDasharray="6 4" opacity={0.75} />
        ))}
        {sel && cellsOf(sel).map(([x, y]) => (
          <Polygon key={`s${x},${y}`} points={tilePoints(x, y)} fill="rgba(198,255,61,0.22)" stroke={colors.neon} strokeWidth={1.6} />
        ))}
        {layers.map((l) => {
          if (l.mech) { const g = project(l.mech.x, l.mech.y, 0); return <G key="mecanico" transform={`translate(${f1(g.x)} ${f1(g.y)}) scale(0.78) translate(${-f1(g.x)} ${-f1(g.y)})`}><Mechanic w={l.mech} /></G>; }
          const it = l.it as GarageItem;
          if (l.front) return <G key={`${it.id}f`}><Lift it={it} front /></G>;
          const car = it.kind === 'car' && it.car_id ? cars[it.car_id] : null;
          const small = it.kind !== 'car' && it.kind !== 'lift';
          const sc = project(it.x + 0.5, it.y + 0.5, 0);
          const body = it.kind === 'car' ? (car ? <CarOnBoard it={it} car={car} onLift={onLift(it)} /> : null)
                     : it.kind === 'lift' ? <Lift it={it} /> : <Thing it={it} />;
          return (
            <G key={it.id} onPress={onTapItem ? () => onTapItem(it) : undefined}>
              {small && it.kind !== 'neon' && <Ellipse cx={f1(sc.x + 3)} cy={f1(sc.y + 3)} rx={it.kind === 'flag' ? 9 : 24} ry={it.kind === 'flag' ? 4.5 : 11} fill="#000" opacity={0.3} />}
              {body}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

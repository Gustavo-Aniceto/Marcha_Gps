// Drift virtual: arena redonda vista de cima, 60 s. Segure ◀ ▶ pra virar e o freio de mão pra jogar o carro de lado.
// Pontua pelo ângulo e pela sequência sem bater. Nada vem do GPS.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Polyline, RadialGradient, Stop } from 'react-native-svg';
import { Body, Card, ErrorText, Screen, Title } from '../src/components/ui';
import { PartEl } from '../src/components/CarMarker';
import { GameBoard } from '../src/components/GameBoard';
import { GameCarCard } from '../src/components/GameCarCard';
import { useGameCar } from '../src/lib/useGameCar';
import { useNoSelect } from '../src/lib/useNoSelect';
import { useTrack } from '../src/lib/useTrack';
import { decoDots } from '../src/lib/gameTracks.ts';
import { TrackPicker } from '../src/components/TrackPicker';
import { LayoutPicker } from '../src/components/LayoutPicker';
import { useLayout } from '../src/lib/useLayout';
import { gameKey } from '../src/lib/gameLayouts.ts';
import { carParts } from '../src/lib/carDrawing.ts';
import { ARENA_R, CONE_R, RUN_SECONDS, formatPoints, newDrift, driftLayoutById, step, totalScore, verdict, type DriftInput, type DriftState } from '../src/lib/driftPhysics.ts';
import { submitScore } from '../src/lib/minijogos';
import { colors, fonts } from '../src/theme/tokens.ts';

type Phase = 'ready' | 'run' | 'done';
const VB = ARENA_R + 3;
const CAR_SCALE = 0.17;

const noSelect = (Platform.OS === 'web'
  ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }
  : {}) as object;
// botões de segurar: touchAction 'none' impede o navegador de assumir o toque como rolagem da tela (isso cancelava o
// botão sozinho depois de uns 2 s com o dedo parado e a curva parava)
const holdStyle = (Platform.OS === 'web' ? { touchAction: 'none' } : {}) as object;
const noMenu = Platform.OS === 'web' ? { onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } : {};

function Hold({ label, onChange, flex = 1, big }: { label: string; onChange: (on: boolean) => void; flex?: number; big?: boolean }) {
  const [on, setOn] = useState(false);
  const set = (v: boolean) => { setOn(v); onChange(v); };
  return (
    <Pressable onPressIn={() => set(true)} onPressOut={() => set(false)} accessibilityRole="button" accessibilityLabel={label} {...(noMenu as object)}
               style={{ ...noSelect, ...holdStyle, flex, minHeight: big ? 84 : 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                        borderColor: on ? colors.neon : colors.line, backgroundColor: on ? 'rgba(201,238,98,0.22)' : colors.panelAlt }}>
      <Text selectable={false} style={{ ...noSelect, color: on ? colors.neon : colors.text, fontFamily: fonts.display, fontSize: big ? 15 : 28, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}

export default function Drift() {
  useNoSelect();
  const { track, setTrack } = useTrack();
  const { layoutId, setLayoutId } = useLayout('drift');
  const layout = driftLayoutById(layoutId);
  const key = gameKey('drift', layout.id);
  const keyRef = useRef(key); keyRef.current = key;
  const layoutRef = useRef(layout); layoutRef.current = layout;
  const D = track.drift;
  const dots = React.useMemo(() => decoDots(D.deco, ARENA_R), [D.deco]);
  const g = useGameCar();
  const look = g.car;
  const hpRef = useRef(400);
  hpRef.current = g.hp;
  const [phase, setPhase] = useState<Phase>('ready');
  const [, frame] = useState(0);
  const [result, setResult] = useState<{ points: number; best: number | null; isBest: boolean; chain: number; hits: number; error?: string } | null>(null);
  const [boardKey, setBoardKey] = useState(0);

  const st = useRef<DriftState>(newDrift());
  const input = useRef<{ left: boolean; right: boolean; brake: boolean }>({ left: false, right: false, brake: false });
  const raf = useRef(0);
  const trail = useRef<number[][]>([]);
  const phaseRef = useRef<Phase>('ready');
  const blockedRef = useRef(true); blockedRef.current = !g.car || g.needsHp;

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const parts = React.useMemo(() => carParts({ body: look?.body_type, color: look?.color ?? '#B9C0CB', tint: look?.tint, spoiler: look?.spoiler }), [look]);

  const finish = useCallback(async () => {
    cancelAnimationFrame(raf.current);
    phaseRef.current = 'done'; setPhase('done');
    const s = st.current; const points = totalScore(s);
    const r = await submitScore(keyRef.current, points);
    setResult(r.ok ? { points, best: r.r.best, isBest: r.r.is_best, chain: Math.round(s.bestChain), hits: s.hits }
                   : { points, best: null, isBest: false, chain: Math.round(s.bestChain), hits: s.hits, error: r.error });
    setBoardKey((k) => k + 1);
  }, []);

  const start = useCallback(() => {
    cancelAnimationFrame(raf.current);
    st.current = newDrift(hpRef.current, layoutRef.current); trail.current = []; setResult(null);
    phaseRef.current = 'run'; setPhase('run');
    let last = performance.now(); let n = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const i = input.current;
      const inp: DriftInput = { steer: i.left === i.right ? 0 : i.left ? -1 : 1, handbrake: i.brake };
      let s = st.current;
      for (let k = 0; k < 2 && !s.done; k++) s = step(s, inp, dt / 2);
      st.current = s;
      if (s.drifting && n++ % 2 === 0) {
        // marcas das duas rodas de trás
        const fx = Math.cos(s.h), fy = Math.sin(s.h), bx = s.x - fx * 1.6, by = s.y - fy * 1.6;
        trail.current.push([bx - fy * 0.85, by + fx * 0.85, bx + fy * 0.85, by - fx * 0.85]);
        if (trail.current.length > 140) trail.current.shift();
      } else if (!s.drifting && trail.current.length && n++ % 3 === 0) trail.current.shift(); // marca some aos poucos
      frame((x) => x + 1);
      if (s.done) { finish(); return; }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [finish]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const set = (e: KeyboardEvent, v: boolean) => {
      const i = input.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') i.left = v;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') i.right = v;
      else if (e.code === 'Space') { i.brake = v; if (v && phaseRef.current !== 'run' && !blockedRef.current) start(); }
      else return;
      e.preventDefault();
    };
    const down = (e: KeyboardEvent) => set(e, true), up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [start]);

  const s = st.current;
  const left = Math.max(0, Math.ceil(RUN_SECONDS - s.t));
  const running = phase === 'run';
  const deg = (s.h * 180) / Math.PI + 90;

  return (
    <Screen scroll>
      <Title back="/jogos" sub="Jogue o carro de lado e emende as derrapadas sem bater">Drift</Title>
      {(!g.car || g.needsHp) && <GameCarCard g={g} />}
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 30, fontWeight: '900' }}>{formatPoints(running || phase === 'done' ? totalScore(s) : 0)}</Text>
          <Text style={{ color: s.mult > 1 ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontWeight: '800', fontSize: 18 }}>{running && s.pending > 0 ? `×${s.mult}` : ''}</Text>
          <Text style={{ color: colors.textDim, fontFamily: fonts.mono, fontWeight: '800', fontSize: 18 }}>{running ? `${left}s` : `${RUN_SECONDS}s`}</Text>
        </View>
        <View style={{ aspectRatio: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: D.page, borderWidth: 1, borderColor: s.hitFlash > 0 ? '#FF4D4D' : colors.line }}>
          <Svg width="100%" height="100%" viewBox={`${-VB} ${-VB} ${VB * 2} ${VB * 2}`}>
            <Circle r={ARENA_R} fill={D.ground} stroke={s.near ? colors.neon : D.ring} strokeWidth={s.near ? 1.4 : 0.7} strokeOpacity={s.near ? 1 : 0.8} />
            <Circle r={ARENA_R * 0.66} fill="none" stroke={D.inner} strokeOpacity={0.1} strokeWidth={0.4} strokeDasharray="2 3" />
            {dots.map((d, i) => D.deco === 'rain'
              ? <Ellipse key={i} cx={d.x} cy={d.y} rx={d.r * 1.8} ry={d.r * 0.8} fill={D.ring} opacity={0.12} />
              : <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill={D.deco === 'sand' ? D.inner : D.ring} opacity={D.deco === 'sand' ? 0.18 : 0.8} />)}
            {layout.cones.map((c, i) => c.r > 10
              ? <Circle key={i} cx={c.x} cy={c.y} r={c.r} fill={D.page} stroke={D.ring} strokeWidth={0.7} strokeOpacity={0.8} />
              : <G key={i}><Circle cx={c.x} cy={c.y} r={c.r} fill={D.cone} stroke={D.coneRing} strokeWidth={0.8} /><Circle cx={c.x} cy={c.y} r={c.r * 0.5} fill={D.coneCore} /></G>)}
            <Defs>
              <RadialGradient id="smoke" cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {trail.current.length > 1 && [0, 1].map((k) => (
              <Polyline key={k} points={trail.current.map((p) => `${p[k * 2].toFixed(1)},${p[k * 2 + 1].toFixed(1)}`).join(' ')}
                        fill="none" stroke={D.skid} strokeOpacity={0.75} strokeWidth={0.9} strokeLinejoin="round" />
            ))}
            {s.drifting && trail.current.slice(-8).map((p, i, a) => (
              <Circle key={i} cx={(p[0] + p[2]) / 2} cy={(p[1] + p[3]) / 2} r={1.6 + (a.length - i) * 0.55} fill="url(#smoke)" opacity={0.25 + 0.75 * (i / a.length)} />
            ))}
            <G transform={`translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${deg.toFixed(1)}) scale(${CAR_SCALE})`}>
              {parts.map((p, i) => <PartEl key={i} p={p} />)}
            </G>
          </Svg>
          {phase !== 'run' && !(!g.car || g.needsHp) && (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(8,9,12,0.66)', padding: 16 }}>
              {phase === 'done' && result ? (
                <>
                  <Text style={{ color: result.isBest ? colors.neon : colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{result.isBest ? 'NOVO RECORDE!' : verdict(result.points).toUpperCase()}</Text>
                  <Text style={{ color: '#fff', fontFamily: fonts.display, fontSize: 44, fontWeight: '900', letterSpacing: -1 }}>{formatPoints(result.points)}</Text>
                  <Text style={{ color: colors.textDim, fontSize: 13 }}>{result.error ? result.error : `Maior sequência ${formatPoints(result.chain)} · ${result.hits} ${result.hits === 1 ? 'batida' : 'batidas'}`}</Text>
                  {!result.isBest && !result.error && result.best ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>Seu melhor: {formatPoints(result.best)} pts</Text> : null}
                </>
              ) : (
                <Text style={{ color: colors.textDim, fontSize: 13, textAlign: 'center' }}>{layout.name} · {layout.sub}</Text>
              )}
              <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={phase === 'done' ? 'Jogar de novo' : 'Começar'}
                         style={{ marginTop: 6, paddingHorizontal: 28, minHeight: 56, borderRadius: 28, backgroundColor: colors.neon, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#0B0D10', fontFamily: fonts.display, fontSize: 20, fontWeight: '900' }}>{phase === 'done' ? 'Jogar de novo' : 'Começar'}</Text>
              </Pressable>
            </View>
          )}
        </View>
        {running && (
          <View style={{ gap: 6 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#15171C', overflow: 'hidden' }}>
              <View style={{ height: 8, width: `${Math.round(Math.min(1, s.drifting ? (s.driftT % 1.5) / 1.5 : 0) * 100)}%`, backgroundColor: colors.neon }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: s.drifting ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontWeight: '800' }}>{s.drifting ? `DRIFT ${Math.round(s.slip * 57.3)}°${s.bonus >= 1 ? ` · PAREDE +${formatPoints(Math.round(s.bonus))}` : ''}` : 'Solte o carro de lado'}</Text>
              <Text style={{ color: colors.textDim, fontFamily: fonts.mono, fontWeight: '800' }}>{s.pending > 0 ? `+${formatPoints(Math.round(s.pending))}` : ''}</Text>
            </View>
          </View>
        )}
        {running && s.hitFlash > 0 && <Text style={{ color: '#FF4D4D', fontWeight: '800', textAlign: 'center' }}>Bateu! A sequência zerou.</Text>}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Hold label="◀" onChange={(v) => { input.current.left = v; }} />
          <Hold label="FREIO DE MÃO" big flex={2} onChange={(v) => { input.current.brake = v; }} />
          <Hold label="▶" onChange={(v) => { input.current.right = v; }} />
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 17 }}>
          Segure ◀ ou ▶ pra virar e toque no freio de mão pra o carro escorregar. Quanto mais de lado e mais tempo seguido, mais pontos.
          {Platform.OS === 'web' ? ' No computador: setas ou A/D e barra de espaço.' : ''}
        </Text>
      </Card>
      {!running && (
        <Card style={{ gap: 12 }}>
          <LayoutPicker game="drift" value={layout.id} onChange={setLayoutId} />
          <TrackPicker value={track.id} onChange={setTrack} />
        </Card>
      )}
      {!running && !(!g.car || g.needsHp) && <GameCarCard g={g} />}
      <GameBoard game={key} title={`Drift · ${layout.name}`} refreshKey={boardKey} />
    </Screen>
  );
}

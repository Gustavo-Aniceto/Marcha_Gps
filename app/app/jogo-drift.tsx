// Drift virtual: arena redonda vista de cima, 60 s. Segure ◀ ▶ pra virar e o freio de mão pra jogar o carro de lado.
// Pontua pelo ângulo e pela sequência sem bater. Nada vem do GPS.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Polyline } from 'react-native-svg';
import { Body, Card, ErrorText, Screen, Title } from '../src/components/ui';
import { PartEl } from '../src/components/CarMarker';
import { GameBoard } from '../src/components/GameBoard';
import { db } from '../src/lib/db';
import { useSession } from '../src/lib/session';
import { carParts } from '../src/lib/carDrawing.ts';
import { ARENA_R, CONE_R, RUN_SECONDS, formatPoints, newDrift, step, totalScore, verdict, type DriftInput, type DriftState } from '../src/lib/driftPhysics.ts';
import { submitScore } from '../src/lib/minijogos';
import { colors, fonts } from '../src/theme/tokens.ts';

interface Look { color: string | null; body_type: string | null; tint: string | null; spoiler: boolean | null }
type Phase = 'ready' | 'run' | 'done';
const VB = ARENA_R + 3;
const CAR_SCALE = 0.17;

function Hold({ label, onChange, flex = 1, big }: { label: string; onChange: (on: boolean) => void; flex?: number; big?: boolean }) {
  const [on, setOn] = useState(false);
  const set = (v: boolean) => { setOn(v); onChange(v); };
  return (
    <Pressable onPressIn={() => set(true)} onPressOut={() => set(false)} accessibilityRole="button" accessibilityLabel={label}
               style={{ flex, minHeight: big ? 84 : 72, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
                        borderColor: on ? colors.neon : colors.line, backgroundColor: on ? 'rgba(201,238,98,0.22)' : colors.panelAlt }}>
      <Text style={{ color: on ? colors.neon : colors.text, fontFamily: fonts.display, fontSize: big ? 15 : 28, fontWeight: '900' }}>{label}</Text>
    </Pressable>
  );
}

export default function Drift() {
  const { profile } = useSession();
  const [phase, setPhase] = useState<Phase>('ready');
  const [, frame] = useState(0);
  const [look, setLook] = useState<Look | null>(null);
  const [result, setResult] = useState<{ points: number; best: number | null; isBest: boolean; chain: number; hits: number; error?: string } | null>(null);
  const [boardKey, setBoardKey] = useState(0);

  const st = useRef<DriftState>(newDrift());
  const input = useRef<{ left: boolean; right: boolean; brake: boolean }>({ left: false, right: false, brake: false });
  const raf = useRef(0);
  const trail = useRef<number[][]>([]);
  const phaseRef = useRef<Phase>('ready');

  useEffect(() => {
    if (!profile) return;
    db.from('cars').select('color, body_type, tint, spoiler').eq('owner_id', profile.id).eq('is_active', true).maybeSingle()
      .then(({ data }) => { if (data) setLook(data as Look); });
    return () => cancelAnimationFrame(raf.current);
  }, [profile]);

  const parts = React.useMemo(() => carParts({ body: look?.body_type, color: look?.color ?? '#B9C0CB', tint: look?.tint, spoiler: look?.spoiler }), [look]);

  const finish = useCallback(async () => {
    cancelAnimationFrame(raf.current);
    phaseRef.current = 'done'; setPhase('done');
    const s = st.current; const points = totalScore(s);
    const r = await submitScore('drift', points);
    setResult(r.ok ? { points, best: r.r.best, isBest: r.r.is_best, chain: Math.round(s.bestChain), hits: s.hits }
                   : { points, best: null, isBest: false, chain: Math.round(s.bestChain), hits: s.hits, error: r.error });
    setBoardKey((k) => k + 1);
  }, []);

  const start = useCallback(() => {
    cancelAnimationFrame(raf.current);
    st.current = newDrift(); trail.current = []; setResult(null);
    phaseRef.current = 'run'; setPhase('run');
    let last = performance.now(); let n = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const i = input.current;
      const inp: DriftInput = { steer: i.left === i.right ? 0 : i.left ? -1 : 1, handbrake: i.brake };
      let s = st.current;
      for (let k = 0; k < 2 && !s.done; k++) s = step(s, inp, dt / 2);
      st.current = s;
      if (s.drifting && n++ % 2 === 0) { trail.current.push([s.x, s.y]); if (trail.current.length > 160) trail.current.shift(); }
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
      else if (e.code === 'Space') { i.brake = v; if (v && phaseRef.current !== 'run') start(); }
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
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 30, fontWeight: '900' }}>{formatPoints(running || phase === 'done' ? totalScore(s) : 0)}</Text>
          <Text style={{ color: s.mult > 1 ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontWeight: '800', fontSize: 18 }}>{running && s.pending > 0 ? `×${s.mult}` : ''}</Text>
          <Text style={{ color: colors.textDim, fontFamily: fonts.mono, fontWeight: '800', fontSize: 18 }}>{running ? `${left}s` : `${RUN_SECONDS}s`}</Text>
        </View>
        <View style={{ aspectRatio: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: '#15171C', borderWidth: 1, borderColor: s.hitFlash > 0 ? '#FF4D4D' : colors.line }}>
          <Svg width="100%" height="100%" viewBox={`${-VB} ${-VB} ${VB * 2} ${VB * 2}`}>
            <Circle r={ARENA_R} fill="#1D2027" stroke="#C6FF3D" strokeWidth={0.7} strokeOpacity={0.7} />
            <Circle r={ARENA_R * 0.66} fill="none" stroke="#FFFFFF" strokeOpacity={0.06} strokeWidth={0.4} strokeDasharray="2 3" />
            <Circle r={CONE_R} fill="#FF7A1A" stroke="#FFD2A8" strokeWidth={0.8} />
            <Circle r={CONE_R * 0.5} fill="#FFB36B" />
            {trail.current.length > 1 && <Polyline points={trail.current.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')} fill="none" stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={1.1} strokeLinejoin="round" />}
            <G transform={`translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${deg.toFixed(1)}) scale(${CAR_SCALE})`}>
              {parts.map((p, i) => <PartEl key={i} p={p} />)}
            </G>
          </Svg>
          {phase !== 'run' && (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,9,12,0.55)' }}>
              <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={phase === 'done' ? 'Jogar de novo' : 'Começar'}
                         style={{ paddingHorizontal: 28, minHeight: 56, borderRadius: 28, backgroundColor: colors.neon, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#0B0D10', fontFamily: fonts.display, fontSize: 20, fontWeight: '900' }}>{phase === 'done' ? 'Jogar de novo' : 'Começar'}</Text>
              </Pressable>
            </View>
          )}
        </View>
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
      {phase === 'done' && result && (
        <Card accent={result.isBest ? colors.neon : undefined} style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>{verdict(result.points)}</Text>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 34, fontWeight: '900' }}>{formatPoints(result.points)} pts</Text>
          {result.error ? <ErrorText>{result.error}</ErrorText> : (
            <Text style={{ color: result.isBest ? colors.neon : colors.textDim, fontWeight: '700' }}>
              {result.isBest ? 'Novo recorde seu!' : `Seu melhor: ${result.best ? formatPoints(result.best) : '—'} pts`}
            </Text>
          )}
          <Body dim>{`Maior sequência: ${formatPoints(result.chain)} pts · ${result.hits} ${result.hits === 1 ? 'batida' : 'batidas'}`}</Body>
        </Card>
      )}
      <GameBoard game="drift" refreshKey={boardKey} />
    </Screen>
  );
}

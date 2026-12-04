// Arrancada virtual: sinal de largada, reação, troca de marcha na faixa verde do conta-giros, 402 m.
// Todo mundo usa o mesmo carro de teste; o resultado vale pelo ranking da equipe. Nada vem do GPS.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Screen, Title } from '../src/components/ui';
import { CarMarker } from '../src/components/CarMarker';
import { GameBoard } from '../src/components/GameBoard';
import { GameCarCard } from '../src/components/GameCarCard';
import { useGameCar } from '../src/lib/useGameCar';
import {
  GEAR_COUNT, GREEN_ZONE, TRACK_M, ghostDistance, newRace, reactionVerdict, shiftUp, step, formatEt, inGreen, type RaceState,
} from '../src/lib/dragRace.ts';
import { fetchBoard, submitScore, type BoardRow } from '../src/lib/minijogos';
import { colors, fonts } from '../src/theme/tokens.ts';

type Phase = 'ready' | 'lights' | 'armed' | 'run' | 'done' | 'foul';
const CAR = 56;

export default function Arrancada() {
  const g = useGameCar();
  const look = g.car;
  const hpRef = useRef(400);
  hpRef.current = g.hp;
  const [phase, setPhase] = useState<Phase>('ready');
  const [ambers, setAmbers] = useState(0);
  const [, frame] = useState(0);
  const [rival, setRival] = useState<BoardRow | null>(null);
  const [h, setH] = useState(300);
  const [tachW, setTachW] = useState(260);
  const [result, setResult] = useState<{ total: number; reaction: number | null; best: number | null; isBest: boolean; error?: string } | null>(null);
  const [boardKey, setBoardKey] = useState(0);

  const sim = useRef<RaceState>(newRace());
  const phaseRef = useRef<Phase>('ready');
  const greenAt = useRef(0);
  const reaction = useRef<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const raf = useRef(0);
  const rivalRef = useRef<BoardRow | null>(null);
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  useEffect(() => {
    (async () => {
      const eq = await fetchBoard('arrancada', 'equipe');
      let pick = eq.rows.find((r) => !r.is_me);
      if (!pick) pick = (await fetchBoard('arrancada', 'geral')).rows.find((r) => !r.is_me);
      rivalRef.current = pick ?? null; setRival(pick ?? null);
    })();
    return () => { clearTimers(); cancelAnimationFrame(raf.current); };
  }, []);

  const finish = useCallback(async () => {
    cancelAnimationFrame(raf.current);
    const total = Math.round(sim.current.t * 1000 + (reaction.current ?? 0));
    setP('done');
    const r = await submitScore('arrancada', total);
    setResult(r.ok ? { total, reaction: reaction.current, best: r.r.best, isBest: r.r.is_best } : { total, reaction: reaction.current, best: null, isBest: false, error: r.error });
    setBoardKey((k) => k + 1);
  }, []);

  const loop = useCallback(() => {
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      let s = sim.current;
      for (let i = 0; i < 4 && !s.done; i++) s = step(s, dt / 4, hpRef.current);
      sim.current = s;
      frame((n) => n + 1);
      if (s.done) { finish(); return; }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [finish]);

  const launch = useCallback((reactionMs: number) => {
    clearTimers();
    reaction.current = reactionMs;
    sim.current = { ...newRace(), v: 0.5 };
    setP('run');
    loop();
  }, [loop]);

  const start = () => {
    clearTimers(); cancelAnimationFrame(raf.current);
    sim.current = newRace(); reaction.current = null; setResult(null); setAmbers(0); setP('lights');
    const wait = 500 + Math.random() * 1500;
    timers.current.push(setTimeout(() => setAmbers(1), 600), setTimeout(() => setAmbers(2), 1200), setTimeout(() => setAmbers(3), 1800));
    timers.current.push(setTimeout(() => {
      greenAt.current = performance.now(); setP('armed'); frame((n) => n + 1);
      timers.current.push(setTimeout(() => { if (phaseRef.current === 'armed') launch(1500); }, 1500));
    }, 1800 + wait));
  };

  const blocked = !g.car || g.needsHp;
  const blockedRef = useRef(false); blockedRef.current = blocked;
  const press = useCallback(() => {
    const p = phaseRef.current;
    if (blockedRef.current && (p === 'ready' || p === 'done' || p === 'foul')) return;
    if (p === 'ready' || p === 'done' || p === 'foul') return start();
    if (p === 'lights') { clearTimers(); reaction.current = null; setP('foul'); return; }
    if (p === 'armed') return launch(Math.round(performance.now() - greenAt.current));
    if (p === 'run') { sim.current = shiftUp(sim.current); frame((n) => n + 1); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const s = sim.current;
  const running = phase === 'run' || phase === 'done';
  const myTop = (1 - (running ? s.d : 0) / TRACK_M) * (h - CAR);
  const sinceGreen = phase === 'run' ? performance.now() - greenAt.current : phase === 'done' && rival ? rival.best : 0;
  const rvTop = (1 - (rival && (phase === 'run' || phase === 'done') ? ghostDistance(rival.best, sinceGreen) : 0) / TRACK_M) * (h - CAR);
  const label = (r: BoardRow) => r.display_name || `@${r.username}`;
  const btn = phase === 'ready' ? 'Preparar' : phase === 'lights' ? 'Espere o verde…' : phase === 'armed' ? 'LARGAR!' : phase === 'run' ? 'MARCHA!' : 'Correr de novo';
  const btnColor = phase === 'armed' ? '#3DDC84' : phase === 'run' ? (inGreen(s.rpm) ? colors.neon : colors.panelAlt) : colors.neon;
  const verdict = result && reactionVerdict(result.reaction);

  return (
    <Screen scroll>
      <Title back="/jogos" sub="Largue no verde e troque de marcha na faixa verde">Arrancada</Title>
      <GameCarCard g={g} />
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }} accessibilityLabel="Sinal de largada">
          {[1, 2, 3].map((n) => <View key={n} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: ambers >= n && phase === 'lights' ? '#FFB020' : '#2A2D35' }} />)}
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: phase === 'armed' || phase === 'run' ? '#3DDC84' : phase === 'foul' ? '#FF4D4D' : '#2A2D35' }} />
        </View>
        <View style={{ flexDirection: 'row', height: 300, borderRadius: 16, overflow: 'hidden', backgroundColor: '#15171C', borderWidth: 1, borderColor: colors.line }}
              onLayout={(e) => setH(e.nativeEvent.layout.height)}>
          <View style={{ flex: 1, borderRightWidth: 1, borderColor: colors.line }}>
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6, backgroundColor: '#fff', opacity: 0.8 }} />
            <View style={{ position: 'absolute', left: 0, right: 0, top: myTop, alignItems: 'center' }}>
              <CarMarker color={look?.color ?? '#B9C0CB'} body={look?.body_type} tint={look?.tint} spoiler={look?.spoiler} size={CAR} heading={0} />
            </View>
            <Text style={{ position: 'absolute', bottom: 4, left: 8, color: colors.textMuted, fontSize: 11 }}>Você</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6, backgroundColor: '#fff', opacity: 0.8 }} />
            {rival && (
              <View style={{ position: 'absolute', left: 0, right: 0, top: rvTop, alignItems: 'center', opacity: 0.75 }}>
                <CarMarker color="#7A8494" size={CAR} heading={0} />
              </View>
            )}
            <Text style={{ position: 'absolute', bottom: 4, left: 8, color: colors.textMuted, fontSize: 11 }} numberOfLines={1}>
              {rival ? `${label(rival)} · ${formatEt(rival.best)}` : 'Sem rival ainda'}
            </Text>
          </View>
        </View>

        {/* conta-giros */}
        <View onLayout={(e) => setTachW(e.nativeEvent.layout.width)} style={{ height: 26, borderRadius: 13, backgroundColor: '#15171C', overflow: 'hidden', borderWidth: 1, borderColor: colors.line }}>
          <View style={{ position: 'absolute', left: GREEN_ZONE[0] * tachW, width: (GREEN_ZONE[1] - GREEN_ZONE[0]) * tachW, top: 0, bottom: 0, backgroundColor: 'rgba(61,220,132,0.35)' }} />
          <View style={{ position: 'absolute', left: 0, width: Math.max(4, s.rpm * tachW), top: 0, bottom: 0, backgroundColor: s.limiter ? '#FF4D4D' : inGreen(s.rpm) ? colors.neon : '#5B6270', opacity: running ? 0.9 : 0.3 }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, fontFamily: fonts.mono, fontWeight: '800' }}>{running ? `${s.gear + 1}ª / ${GEAR_COUNT}` : '—'}</Text>
          <Text style={{ color: colors.text, fontFamily: fonts.mono, fontWeight: '800' }}>{running ? `${Math.round(s.v * 3.6)} km/h` : '—'}</Text>
          <Text style={{ color: colors.text, fontFamily: fonts.mono, fontWeight: '800' }}>{running ? `${Math.round(s.d)} m` : `${TRACK_M} m`}</Text>
        </View>

        <Pressable onPressIn={press} accessibilityRole="button" accessibilityLabel={btn} disabled={blocked && (phase === 'ready' || phase === 'done' || phase === 'foul')}
                   style={{ minHeight: 76, opacity: blocked && (phase === 'ready' || phase === 'done' || phase === 'foul') ? 0.4 : 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: btnColor }}>
          <Text style={{ color: btnColor === colors.panelAlt ? colors.text : '#0B0D10', fontFamily: fonts.display, fontSize: 24, fontWeight: '900' }}>{btn}</Text>
        </Pressable>
        <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }}>
          {Platform.OS === 'web' ? 'Dá pra usar a barra de espaço também.' : ' '} Toque na hora do verde e a cada troca, com o giro na faixa verde.
        </Text>
      </Card>

      {phase === 'foul' && <Card accent="#FF4D4D"><Body>Queimou a largada! Espere o sinal verde acender antes de tocar.</Body></Card>}
      {phase === 'done' && result && (
        <Card accent={result.isBest ? colors.neon : undefined} style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>{verdict?.label}{result.reaction != null ? ` · reação ${result.reaction} ms` : ''}</Text>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 34, fontWeight: '900' }}>{formatEt(result.total)}</Text>
          {result.error ? <ErrorText>{result.error}</ErrorText> : (
            <Text style={{ color: result.isBest ? colors.neon : colors.textDim, fontWeight: '700' }}>
              {result.isBest ? 'Novo recorde seu!' : `Seu melhor: ${result.best ? formatEt(result.best) : '—'}`}
              {rival && result.total < rival.best ? ` · Você ganhou de ${label(rival)}!` : rival ? ` · ${label(rival)} foi mais rápido` : ''}
            </Text>
          )}
        </Card>
      )}
      <GameBoard game="arrancada" refreshKey={boardKey} />
    </Screen>
  );
}

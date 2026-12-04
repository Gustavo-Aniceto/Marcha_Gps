// Arrancada virtual: sinal de largada, reação, troca de marcha na faixa verde do conta-giros, 402 m.
// Todo mundo usa o mesmo carro de teste; o resultado vale pelo ranking da equipe. Nada vem do GPS.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Body, Button, Card, ErrorText, Screen, Title } from '../src/components/ui';
import { CarMarker } from '../src/components/CarMarker';
import { GameBoard } from '../src/components/GameBoard';
import { Tacho } from '../src/components/Tacho';
import { GameCarCard } from '../src/components/GameCarCard';
import { useGameCar } from '../src/lib/useGameCar';
import { useNoSelect } from '../src/lib/useNoSelect';
import { useTrack } from '../src/lib/useTrack';
import { TrackPicker } from '../src/components/TrackPicker';
import { LayoutPicker } from '../src/components/LayoutPicker';
import { useLayout } from '../src/lib/useLayout';
import { dragLayoutById, gameKey } from '../src/lib/gameLayouts.ts';
import {
  GEAR_COUNT, GREEN_ZONE, SHIFT_LABEL, ghostDistance, newRace, reactionVerdict, shiftUp, step, formatEt, inGreen, type RaceState,
} from '../src/lib/dragRace.ts';
import { fetchBoard, submitScore } from '../src/lib/minijogos';
import { loadLastRun, saveLastRun } from '../src/lib/lastRun';
import { colors, fonts } from '../src/theme/tokens.ts';

type Phase = 'ready' | 'lights' | 'armed' | 'run' | 'done' | 'foul';
const noSelect = (Platform.OS === 'web'
  ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }
  : {}) as object;
const noMenu = Platform.OS === 'web' ? { onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault() } : {};
const CAR = 56;

export default function Arrancada() {
  useNoSelect();
  const { track, setTrack } = useTrack();
  const { layoutId, setLayoutId } = useLayout('arrancada');
  const layout = dragLayoutById(layoutId);
  const LEN = layout.len;
  const lenRef = useRef(LEN); lenRef.current = LEN;
  const key = gameKey('arrancada', layout.id);
  const keyRef = useRef(key); keyRef.current = key;
  const T = track.drag;
  const g = useGameCar();
  const look = g.car;
  const hpRef = useRef(400);
  hpRef.current = g.hp;
  const [phase, setPhase] = useState<Phase>('ready');
  const [ambers, setAmbers] = useState(0);
  const [, frame] = useState(0);
  // fantasma = a sua puxada anterior (ou, na primeira vez, o seu melhor tempo do ranking)
  const [rival, setRival] = useState<{ best: number; label: string } | null>(null);
  const win = useWindowDimensions();
  // tudo (luzes, pista, conta-giros e botão) precisa caber numa tela de celular sem rolar: a pista se ajusta à altura que sobra
  const tachSize = Math.max(150, Math.min(230, win.width - 150, win.height * 0.26));
  const overhead = 66 + 56 + tachSize * 0.86 + 22 + 18 + 76 + 32 + 12 * 6 + 40;
  const h = Math.round(Math.max(150, Math.min(340, win.height - overhead)));
  const [result, setResult] = useState<{ total: number; reaction: number | null; best: number | null; isBest: boolean; error?: string } | null>(null);
  const [boardKey, setBoardKey] = useState(0);

  const sim = useRef<RaceState>(newRace(402));
  const phaseRef = useRef<Phase>('ready');
  const greenAt = useRef(0);
  const reaction = useRef<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const raf = useRef(0);
    const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  useEffect(() => {
    let alive = true;
    lastTotal.current = null; setRival(null);
    (async () => {
      const last = await loadLastRun(key);
      if (!alive) return;
      if (last) { setRival({ best: last, label: 'Sua puxada anterior' }); return; }
      const mine = (await fetchBoard(key, 'geral')).rows.find((r) => r.is_me);
      if (alive && mine) setRival({ best: mine.best, label: 'Seu melhor tempo' });
    })();
    return () => { alive = false; };
  }, [key]);
  useEffect(() => {
    return () => { clearTimers(); cancelAnimationFrame(raf.current); };
  }, []);

  const finish = useCallback(async () => {
    cancelAnimationFrame(raf.current);
    const total = Math.round(sim.current.t * 1000 + (reaction.current ?? 0));
    setP('done');
    const r = await submitScore(keyRef.current, total);
    saveLastRun(keyRef.current, total); lastTotal.current = total;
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
    sim.current = { ...newRace(lenRef.current), v: 0.5 };
    setP('run');
    loop();
  }, [loop]);

  const lastTotal = useRef<number | null>(null);
  const start = () => {
    if (lastTotal.current) setRival({ best: lastTotal.current, label: 'Sua puxada anterior' });
    clearTimers(); cancelAnimationFrame(raf.current);
    sim.current = newRace(lenRef.current); reaction.current = null; setResult(null); setAmbers(0); setP('lights');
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
  const myTop = (1 - (running ? s.d : 0) / LEN) * (h - CAR);
  const sinceGreen = phase === 'run' ? performance.now() - greenAt.current : phase === 'done' && rival ? rival.best : 0;
  const rvTop = (1 - (rival && (phase === 'run' || phase === 'done') ? ghostDistance(rival.best, sinceGreen, LEN) : 0) / LEN) * (h - CAR);
  const btn = phase === 'ready' ? 'Preparar' : phase === 'lights' ? 'Espere o verde…' : phase === 'armed' ? 'LARGAR!' : phase === 'run' ? 'MARCHA!' : 'Correr de novo';
  const btnColor = phase === 'armed' ? '#3DDC84' : phase === 'run' ? (inGreen(s.rpm) ? colors.neon : colors.panelAlt) : colors.neon;
  const verdict = result && reactionVerdict(result.reaction);

  const justShifted = s.lastShift && s.t - s.lastShiftT < 0.9 && phase === 'run';
  const shiftBad = s.lastShift === 'cedo' || s.lastShift === 'muito_cedo' || s.lastShift === 'tarde';
  const showHint = phase === 'done' && result ? `${formatEt(result.total)}${result.isBest ? ' · RECORDE!' : ''}` : phase === 'foul' ? 'QUEIMOU A LARGADA' : phase === 'run' ? (justShifted ? SHIFT_LABEL[s.lastShift!] : s.limiter ? 'CORTE DE GIRO! TROQUE!' : inGreen(s.rpm) ? 'TROCA AGORA!' : '') : '';
  const lampOn = (n: number) => phase === 'lights' && ambers >= n;
  const bulbs: { on: boolean; c: string }[] = [
    { on: lampOn(1), c: '#FFB020' }, { on: lampOn(2), c: '#FFB020' }, { on: lampOn(3), c: '#FFB020' },
    { on: phase === 'armed' || phase === 'run', c: '#3DDC84' },
  ];
  const trackPad = CAR / 2;
  const markY = (m: number) => (1 - m / LEN) * (h - CAR) + trackPad;

  return (
    <Screen scroll>
      <Title back="/jogos" sub="Largue no verde e troque de marcha na faixa verde">Arrancada</Title>
      {blocked && <GameCarCard g={g} />}
      <Card style={{ gap: 10 }}>
        {/* árvore de largada */}
        <View style={{ alignSelf: 'center', flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: T.panel, borderWidth: 1, borderColor: '#2B303A' }} accessibilityLabel="Sinal de largada">
          {bulbs.map((b, i) => (
            <View key={i} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: b.on ? `${b.c}33` : 'transparent' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: b.on ? b.c : phase === 'foul' && i === 3 ? '#FF4D4D' : '#23262E', borderWidth: 1, borderColor: b.on ? '#FFFFFF55' : '#343843' }} />
            </View>
          ))}
        </View>

        {/* pista */}
        <View style={{ flexDirection: 'row', height: h, borderRadius: 18, overflow: 'hidden', backgroundColor: T.bg, borderWidth: 1, borderColor: '#2B303A' }}>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: T.edge, opacity: 0.85 }} />
          <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 4, backgroundColor: T.edge, opacity: 0.85 }} />
          {/* marcas de distância */}
          {[0.25, 0.5, 0.75].map((f) => Math.round((f * LEN) / 10) * 10).map((m) => (
            <View key={m} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: markY(m), height: 1, backgroundColor: '#FFFFFF', opacity: 0.07 }}>
              <Text style={{ position: 'absolute', left: 6, top: -14, color: '#8D95A6', fontSize: 10, fontWeight: '700' }}>{m} m</Text>
            </View>
          ))}
          {[0, 1].map((lane) => (
            <View key={lane} style={{ flex: 1, borderRightWidth: lane === 0 ? 2 : 0, borderStyle: 'dashed', borderColor: T.lane }}>
              {/* linha de chegada quadriculada */}
              <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 12, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' }} pointerEvents="none">
                {Array.from({ length: 24 }, (_, i) => <View key={i} style={{ width: '12.5%', height: 6, backgroundColor: (i + Math.floor(i / 8)) % 2 === 0 ? '#F2F2F2' : T.finishDark }} />)}
              </View>
              {/* largada */}
              <View style={{ position: 'absolute', bottom: 8, left: 14, right: 14, height: 2, backgroundColor: T.mark, opacity: 0.45 }} pointerEvents="none" />
              <View style={{ position: 'absolute', left: 0, right: 0, top: lane === 0 ? myTop : rvTop, alignItems: 'center', opacity: lane === 0 ? 1 : (rival ? 0.7 : 0) }}>
                {lane === 0
                  ? <CarMarker color={look?.color ?? '#B9C0CB'} body={look?.body_type} tint={look?.tint} spoiler={look?.spoiler} size={CAR} heading={0} />
                  : <CarMarker color={look?.color ?? '#7A8494'} body={look?.body_type} tint={look?.tint} spoiler={look?.spoiler} size={CAR} heading={0} />}
              </View>
              <Text style={{ position: 'absolute', bottom: 12, left: 8, right: 4, color: '#8D95A6', fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
                {lane === 0 ? 'Você' : rival ? `${rival.label} · ${formatEt(rival.best)}` : 'Corra uma vez e ela vira seu rival'}
              </Text>
            </View>
          ))}
          {/* progresso */}
          <View style={{ position: 'absolute', right: 8, top: 18, bottom: 10, width: 4, borderRadius: 2, backgroundColor: '#FFFFFF14' }} pointerEvents="none">
            <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${Math.round((running ? s.d / LEN : 0) * 100)}%`, borderRadius: 2, backgroundColor: colors.neon }} />
          </View>
        </View>

        {/* conta-giros */}
        <Tacho size={tachSize} rpm={s.rpm} gear={s.gear + 1} kmh={Math.round(s.v * 3.6)} limiter={s.limiter} active={running} />
        <Text style={{ minHeight: 20, textAlign: 'center', fontFamily: fonts.display, fontWeight: '900', fontSize: 16, letterSpacing: 1, color: s.limiter || (justShifted && shiftBad) ? '#FF4D4D' : colors.neon }}>{showHint}</Text>
        <Text style={{ textAlign: 'center', color: colors.textDim, fontFamily: fonts.mono, fontWeight: '700' }}>{running ? `${Math.round(s.d)} m de ${LEN} m` : `${LEN} m`}</Text>

        <Pressable onPressIn={press} accessibilityRole="button" accessibilityLabel={btn} {...(noMenu as object)} disabled={blocked && (phase === 'ready' || phase === 'done' || phase === 'foul')}
                   style={({ pressed }) => ({ ...noSelect, minHeight: 80, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: btnColor,
                                              opacity: blocked && (phase === 'ready' || phase === 'done' || phase === 'foul') ? 0.4 : pressed ? 0.85 : 1,
                                              borderWidth: 2, borderColor: phase === 'armed' ? '#C8FFE0' : 'transparent' })}>
          <Text selectable={false} style={{ color: btnColor === colors.panelAlt ? colors.text : '#0B0D10', fontFamily: fonts.display, fontSize: 26, fontWeight: '900', letterSpacing: 0.5 }}>{btn}</Text>
        </Pressable>
        <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 17 }}>
          Toque quando acender o verde e depois a cada troca, com o ponteiro na faixa verde. {Platform.OS === 'web' ? 'No computador, a barra de espaço também vale.' : ''}
        </Text>
      </Card>

      {(phase === 'ready' || phase === 'done' || phase === 'foul') && (
        <Card style={{ gap: 12 }}><LayoutPicker game="arrancada" value={layout.id} onChange={setLayoutId} /><TrackPicker value={track.id} onChange={setTrack} /></Card>
      )}
      {!blocked && <GameCarCard g={g} />}
      {phase === 'foul' && <Card accent="#FF4D4D"><Body>Queimou a largada! Espere o sinal verde acender antes de tocar.</Body></Card>}
      {phase === 'done' && result && (
        <Card accent={result.isBest ? colors.neon : undefined} style={{ gap: 6 }}>
          <Text style={{ color: verdict?.tone === 'bom' ? colors.neon : verdict?.tone === 'ruim' ? '#FF8A8A' : colors.textMuted, fontSize: 12, fontWeight: '800' }}>
            {verdict?.label}{result.reaction != null ? ` · reação ${result.reaction} ms` : ''}
          </Text>
          <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 40, fontWeight: '900', letterSpacing: -1 }}>{formatEt(result.total)}</Text>
          {result.error ? <ErrorText>{result.error}</ErrorText> : (
            <Text style={{ color: result.isBest ? colors.neon : colors.textDim, fontWeight: '700' }}>
              {result.isBest ? 'Novo recorde seu!' : `Seu melhor: ${result.best ? formatEt(result.best) : '—'}`}
              {rival && result.total < rival.best ? ` · Você ganhou da ${rival.label.toLowerCase()}!` : rival ? ` · A ${rival.label.toLowerCase()} foi mais rápida` : ''}
            </Text>
          )}
        </Card>
      )}
      <GameBoard game={key} title={`Arrancada · ${layout.name}`} refreshKey={boardKey} />
    </Screen>
  );
}

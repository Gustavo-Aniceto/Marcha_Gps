// Modo exibição do Diagnóstico: painel esportivo em tela cheia (relógios + números) pra deixar o celular como tela de monitoramento.
// Só mostra o que o carro informou; velocidade nem é lida. Os picos ficam na tela (não vão pro banco). Mantém a tela acesa enquanto aberto.
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, corner } from '../../theme/tokens.ts';
import { TONE_COLOR, arcPath, arcPoint, dashAlerts, dashLayout, fmt, fraction, toneOf, ticks, updatePeaks, type GaugeSpec, type Peaks } from '../../lib/liveDash.ts';
import type { Live } from '../../lib/obd.ts';

type Skin = 'esportivo' | 'digital';

/** Valor que desliza até o novo número (o ponteiro não "pula" a cada leitura do adaptador). */
function useEased(target: number | undefined, speed = 0.16): number | undefined {
  const [v, setV] = useState<number | undefined>(target);
  const cur = useRef<number | undefined>(target);
  const goal = useRef<number | undefined>(target);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    goal.current = target;
    if (target == null) { cur.current = undefined; setV(undefined); return; }
    if (cur.current == null) { cur.current = target; setV(target); return; }
    if (raf.current != null) return;
    const step = () => {
      const g = goal.current, c = cur.current;
      if (g == null || c == null) { raf.current = null; return; }
      const next = Math.abs(g - c) < Math.max(0.0005 * Math.abs(g), 0.02) ? g : c + (g - c) * speed;
      cur.current = next; setV(next);
      raf.current = next === g ? null : requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [target, speed]);
  useEffect(() => () => { if (raf.current != null) cancelAnimationFrame(raf.current); raf.current = null; }, []);
  return v;
}

/** Relógio redondo: faixa colorida, marcas, ponteiro, valor grande no centro e (opcional) marca do pico. */
function Dial({ spec, value, size, peak, big = false }: { spec: GaugeSpec; value: number | undefined; size: number; peak?: number; big?: boolean }) {
  const eased = useEased(value);
  const f = eased == null ? 0 : fraction(spec, eased);
  const tone = toneOf(spec, value);   // a cor segue o valor real, não o que está deslizando
  const color = value == null ? colors.textMuted : TONE_COLOR[tone];
  const from = spec.min < 0 ? fraction(spec, 0) : 0;
  const lo = Math.min(from, f), hi = Math.max(from, f);
  const [nx, ny] = arcPoint(100, 100, 70, f);
  const marks = ticks(spec);
  const pk = peak != null ? fraction(spec, peak) : null;
  return (
    <View accessible accessibilityLabel={`${spec.label}: ${value == null ? 'sem leitura' : `${fmt(spec, value)} ${spec.unit}`}`}>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Circle cx={100} cy={100} r={97} fill="#0E1013" stroke="#272B33" strokeWidth={2} />
        <Path d={arcPath(100, 100, 80, 0, 1)} stroke="#1B1E24" strokeWidth={13} fill="none" />
        {spec.zones.map((z, i) => (
          <Path key={i} d={arcPath(100, 100, 80, fraction(spec, z.from), fraction(spec, z.to))} stroke={TONE_COLOR[z.tone]} strokeOpacity={0.3} strokeWidth={13} fill="none" />
        ))}
        {hi - lo > 0.004 && <Path d={arcPath(100, 100, 80, lo, hi)} stroke={color} strokeWidth={13} fill="none" />}
        {marks.map((m) => {
          const [x1, y1] = arcPoint(100, 100, 92, m.f), [x2, y2] = arcPoint(100, 100, 86.5, m.f), [lx, ly] = arcPoint(100, 100, 67, m.f);
          return (
            <G key={m.f}>
              <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8D95A6" strokeWidth={1.6} />
              <SvgText x={lx} y={ly + 3.5} fill="#9AA1AF" fontSize={big ? 12 : 10.5} fontWeight="700" textAnchor="middle">{m.label}</SvgText>
            </G>
          );
        })}
        {pk != null && pk > 0.01 && (() => { const [x1, y1] = arcPoint(100, 100, 98, pk), [x2, y2] = arcPoint(100, 100, 74, pk); return <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={2.4} strokeLinecap="round" />; })()}
        {value != null && <Line x1={100} y1={100} x2={nx} y2={ny} stroke={color} strokeWidth={big ? 4 : 3.4} strokeLinecap="round" />}
        <Circle cx={100} cy={100} r={big ? 9 : 8} fill="#14171D" stroke={color} strokeWidth={2.4} />
        <SvgText x={100} y={big ? 152 : 150} fill={color} fontSize={big ? 31 : 27} fontWeight="900" textAnchor="middle">{fmt(spec, value)}</SvgText>
        <SvgText x={100} y={big ? 166 : 164} fill="#7E8696" fontSize={11} fontWeight="700" textAnchor="middle">{spec.unit}</SvgText>
        <SvgText x={100} y={185} fill="#B5B9C1" fontSize={11.5} fontWeight="800" textAnchor="middle" letterSpacing={1.2}>{spec.short}</SvgText>
      </Svg>
    </View>
  );
}

/** Número com rótulo (o que não cabe em relógio) e uma barrinha da escala. */
function Tile({ spec, value, width }: { spec: GaugeSpec; value: number | undefined; width: number }) {
  const tone = toneOf(spec, value);
  const color = value == null ? colors.textMuted : TONE_COLOR[tone];
  const f = value == null ? 0 : fraction(spec, value);
  const from = spec.min < 0 ? fraction(spec, 0) : 0;
  return (
    <View style={{ width, backgroundColor: '#101216', borderRadius: 14, borderWidth: 1, borderColor: '#23262D', padding: 10, gap: 4 }}
          accessible accessibilityLabel={`${spec.label}: ${value == null ? 'sem leitura' : `${fmt(spec, value)} ${spec.unit}`}`}>
      <Text style={{ color: '#9AA1AF', fontSize: 11, fontWeight: '800', letterSpacing: 1 }} numberOfLines={1}>{spec.short}</Text>
      <Text style={{ color, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {fmt(spec, value)}<Text style={{ color: '#7E8696', fontSize: 13, fontWeight: '700' }}> {spec.unit}</Text>
      </Text>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: '#1B1E24', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: `${Math.min(from, f) * 100}%`, width: `${Math.abs(f - from) * 100}%`, top: 0, bottom: 0, backgroundColor: color }} />
      </View>
    </View>
  );
}

function Chip({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
               style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                 backgroundColor: active ? colors.neon : pressed ? '#242830' : '#181B20', borderWidth: 1, borderColor: active ? colors.neon : '#2C3037' })}>
      <Text style={{ color: active ? colors.ink : colors.text, fontWeight: '800', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

const hasFullscreen = () => Platform.OS === 'web' && typeof document !== 'undefined' && !!document.documentElement?.requestFullscreen;

export function LiveDash({ visible, live, liveAt, carName, onClose }: { visible: boolean; live: Live; liveAt: number | null; carName: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [skin, setSkin] = useState<Skin>('esportivo');
  const [peaks, setPeaks] = useState<Peaks>({});
  const [now, setNow] = useState(Date.now());
  const [full, setFull] = useState(false);

  // picos desde que abriu
  useEffect(() => { if (visible) setPeaks((p) => updatePeaks(p, live)); }, [live, visible]);
  useEffect(() => { if (!visible) setPeaks({}); }, [visible]);
  // "sem sinal" se parar de chegar leitura
  useEffect(() => {
    if (!visible) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [visible]);
  // tela sempre acesa (web: Wake Lock; onde não tem, simplesmente não faz nada)
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    let lock: { release: () => Promise<void> } | null = null;
    let dead = false;
    const ask = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
        const l = await nav.wakeLock?.request('screen');
        if (dead) { l?.release().catch(() => undefined); return; }
        lock = l ?? null;
      } catch { /* sem suporte ou negado */ }
    };
    ask();
    const onVis = () => { if (document.visibilityState === 'visible') ask(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { dead = true; document.removeEventListener('visibilitychange', onVis); lock?.release().catch(() => undefined); };
  }, [visible]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  function toggleFull() {
    try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch { /* ignora */ }
  }
  function close() {
    try { if (Platform.OS === 'web' && document.fullscreenElement) document.exitFullscreen(); } catch { /* ignora */ }
    onClose();
  }

  const land = width > height;
  const L = dashLayout(live);
  const alerts = dashAlerts(live);
  const fresh = liveAt != null && now - liveAt < 7000;
  const pad = 14;
  const innerW = width - pad * 2 - (land ? insets.left + insets.right : 0);
  const mainSize = land ? Math.min(height * 0.62, innerW * 0.42) : Math.min(innerW, height * 0.4);
  const dialGrid = land ? Math.floor(Math.min((innerW - mainSize - 28) / 2, (height * 0.62) / 2)) : Math.floor((innerW - 12) / 2);
  const tileCols = land ? 4 : 3;
  const tileW = Math.floor((innerW - 10 * (tileCols - 1)) / tileCols);
  const empty = !L.main && !L.dials.length && !L.tiles.length;

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <View style={{ flex: 1, minWidth: 140, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: fresh ? colors.neon : colors.danger }} />
        <Text style={{ color: fresh ? colors.neon : colors.danger, fontWeight: '900', fontSize: 12, letterSpacing: 1.2 }}>{fresh ? 'AO VIVO' : 'SEM SINAL'}</Text>
        <Text style={{ color: colors.textDim, fontSize: 13, flexShrink: 1 }} numberOfLines={1}>{carName}</Text>
      </View>
      <Chip label="Esportivo" active={skin === 'esportivo'} onPress={() => setSkin('esportivo')} />
      <Chip label="Digital" active={skin === 'digital'} onPress={() => setSkin('digital')} />
      {hasFullscreen() && <Chip label={full ? 'Sair da tela cheia' : 'Tela cheia'} onPress={toggleFull} />}
      <Chip label="Zerar picos" onPress={() => setPeaks(updatePeaks({}, live))} />
      <Chip label="Fechar" onPress={close} />
    </View>
  );

  const alertBar = alerts.length > 0 && (
    <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
      {alerts.map((a, i) => (
        <View key={i} style={{ borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: a.level === 'bad' ? '#3A1517' : '#2E2410', borderWidth: 1, borderColor: a.level === 'bad' ? '#FF5A5A' : '#FFB020' }}>
          <Text style={{ color: a.level === 'bad' ? '#FFC9C9' : '#FFE2A8', fontWeight: '700', fontSize: 14 }}>{a.text}</Text>
        </View>
      ))}
    </View>
  );

  const peakBar = (peaks.rpmMax != null || peaks.coolantMax != null || peaks.batteryMin != null) && (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' }}>
      {peaks.rpmMax != null && <Text style={{ color: colors.textMuted, fontSize: 12 }}>Pico de rotação <Text style={{ color: colors.text, fontWeight: '800' }}>{peaks.rpmMax} rpm</Text></Text>}
      {peaks.coolantMax != null && <Text style={{ color: colors.textMuted, fontSize: 12 }}>Água máx. <Text style={{ color: colors.text, fontWeight: '800' }}>{peaks.coolantMax} °C</Text></Text>}
      {peaks.batteryMin != null && <Text style={{ color: colors.textMuted, fontSize: 12 }}>Tensão mín. <Text style={{ color: colors.text, fontWeight: '800' }}>{String(peaks.batteryMin).replace('.', ',')} V</Text></Text>}
    </View>
  );

  const tiles = L.tiles.length > 0 && (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {L.tiles.map((g) => <Tile key={g.key} spec={g} value={live[g.key]} width={tileW} />)}
    </View>
  );

  const sporty = (
    <View style={{ gap: 12 }}>
      {L.main && L.dials.length > 0 && land ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Dial spec={L.main} value={live[L.main.key]} size={mainSize} big peak={L.main.key === 'rpm' ? peaks.rpmMax : undefined} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: dialGrid * 2, gap: 0 }}>
            {L.dials.map((g) => <Dial key={g.key} spec={g} value={live[g.key]} size={dialGrid} peak={g.key === 'coolantC' ? peaks.coolantMax : undefined} />)}
          </View>
        </View>
      ) : (
        <>
          {L.main && <View style={{ alignItems: 'center' }}><Dial spec={L.main} value={live[L.main.key]} size={mainSize} big peak={L.main.key === 'rpm' ? peaks.rpmMax : undefined} /></View>}
          {L.dials.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              {L.dials.map((g) => <Dial key={g.key} spec={g} value={live[g.key]} size={dialGrid} peak={g.key === 'coolantC' ? peaks.coolantMax : undefined} />)}
            </View>
          )}
        </>
      )}
      {tiles}
    </View>
  );

  // "Digital": tudo em números grandes, fácil de ler de longe
  const all = [L.main, ...L.dials, ...L.tiles].filter((g): g is GaugeSpec => !!g);
  const bigW = Math.floor((innerW - 10) / 2);
  const digital = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {all.map((g) => {
        const v = live[g.key];
        const color = v == null ? colors.textMuted : TONE_COLOR[toneOf(g, v)];
        return (
          <View key={g.key} style={{ width: bigW, backgroundColor: '#101216', borderRadius: corner.card, borderWidth: 1, borderColor: '#23262D', padding: 14, gap: 2 }}
                accessible accessibilityLabel={`${g.label}: ${v == null ? 'sem leitura' : `${fmt(g, v)} ${g.unit}`}`}>
            <Text style={{ color: '#9AA1AF', fontSize: 12, fontWeight: '800', letterSpacing: 1.1 }}>{g.short}</Text>
            <Text style={{ color, fontSize: land ? 48 : 42, fontWeight: '900', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
              {fmt(g, v)}<Text style={{ color: '#7E8696', fontSize: 16, fontWeight: '700' }}> {g.unit}</Text>
            </Text>
          </View>
        );
      })}
    </View>
  );

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={{ flex: 1, backgroundColor: '#07080A', paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8, paddingLeft: pad + (land ? insets.left : 0), paddingRight: pad + (land ? insets.right : 0) }}>
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
          {header}
          {alertBar}
          {empty
            ? <Text style={{ color: colors.textDim, textAlign: 'center', paddingVertical: 40 }}>O carro ainda não mandou dados ao vivo. Aguarde alguns segundos.</Text>
            : skin === 'esportivo' ? sporty : digital}
          {peakBar}
          <Text style={{ color: colors.textMuted, fontSize: 11, textAlign: 'center' }}>
            Dados só na tela, nada é guardado. A velocidade do carro não é lida.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}


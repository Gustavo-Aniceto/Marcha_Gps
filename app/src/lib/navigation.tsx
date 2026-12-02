// Estado da navegação (destino, paradas, rota, recálculo, voz). As telas só leem daqui.
// Roteiro: `stops` são as paradas que faltam (a primeira é o destino atual). Chegou numa e tem mais: segue sozinho pra próxima.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { buildRoute, initialNavState, navStep, routeErrorText, type Fix, type NavState, type NavUpdate, type Route } from './nav.ts';
import { fetchRoute, RoutingError, type Place } from './routing';
import { isOnline, saveRouteForOffline } from './pwa';
import { markAreas } from './markAreas';
import { addStop as addTo, moveStop as moveIn, removeStop as removeFrom } from './trip.ts';

export type NavStatus = 'idle' | 'routing' | 'navigating' | 'rerouting' | 'arrived';

interface NavContext {
  status: NavStatus;
  destination: Place | null;
  /** paradas que faltam (a primeira é o destino atual) */
  stops: Place[];
  /** quantas paradas do roteiro já ficaram pra trás */
  doneStops: number;
  /** acabou de chegar numa parada do meio (mostra por alguns segundos) */
  justArrived: string | null;
  route: Route | null;
  update: NavUpdate | null;
  error: string | null;
  voice: boolean;
  recents: Place[];
  setVoice: (on: boolean) => void;
  start: (dest: Place, from: Fix | null) => void;
  /** começa um roteiro com várias paradas, na ordem */
  startTrip: (places: Place[], from: Fix | null) => void;
  /** põe mais uma parada no fim (parado: começa a navegar até ela) */
  addStop: (p: Place) => void;
  /** tira uma parada (a primeira = pular pra próxima) */
  removeStop: (index: number) => void;
  /** muda a ordem das próximas paradas (a atual não sai do lugar) */
  moveStop: (index: number, dir: -1 | 1) => void;
  stop: () => void;
  onFix: (fix: Fix) => void;
  /** acha uma rota que desvia desses pontos, SEM trocar a atual (null se não deu) */
  findAlternative: (avoid: Point[]) => Promise<Route | null>;
  /** a pessoa aceitou: troca pra rota alternativa (e os recálculos continuam desviando) */
  switchToAlternative: (r: Route, avoid: Point[]) => void;
  speak: (text: string) => void;
  /** rota atual já é a que desvia */
  avoiding: boolean;
}

interface Point { lat: number; lon: number }

const Ctx = createContext<NavContext | null>(null);
const RECENTS_KEY = 'marcha.destinos.recentes';
const VOICE_KEY = 'marcha.navegacao.voz';
const MIN_REROUTE_MS = 8000;
// rota em andamento guardada no aparelho: se o app recarregar (ou abrir sem internet), continua guiando
const ACTIVE_KEY = 'marcha.navegacao.ativa';
const ACTIVE_MAX_MS = 3 * 3_600_000;
const OFFLINE_TEXT = 'Sem internet: seguindo a rota guardada. Recalculo quando o sinal voltar.';

interface SavedNav { dest: Place; route: Route; avoid: { lat: number; lon: number }[]; at: number; stops?: Place[]; done?: number }
function keepRoute(dest: Place, route: Route, avoidPts: { lat: number; lon: number }[], stops: Place[] = [dest], done = 0) {
  const v: SavedNav = { dest, route, avoid: avoidPts, at: Date.now(), stops, done };
  AsyncStorage.setItem(ACTIVE_KEY, JSON.stringify(v)).catch(() => {});
  saveRouteForOffline(route.coords);
  markAreas(route.coords).catch(() => {});  // avisos do OpenStreetMap chegam no caminho todo, em qualquer região
}
function forgetRoute() { AsyncStorage.removeItem(ACTIVE_KEY).catch(() => {}); }

function say(text: string, voice: boolean) {
  if (!voice || !text) return;
  try {
    Speech.stop();
    Speech.speak(text, { language: 'pt-BR', rate: 1.0 });
  } catch { /* sem voz neste aparelho */ }
}

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<NavStatus>('idle');
  const [destination, setDestination] = useState<Place | null>(null);
  const [stops, setStops] = useState<Place[]>([]);
  const [doneStops, setDoneStops] = useState(0);
  const [justArrived, setJustArrived] = useState<string | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [update, setUpdate] = useState<NavUpdate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoiceState] = useState(true);
  const [recents, setRecents] = useState<Place[]>([]);

  const navState = useRef<NavState>(initialNavState());
  const lastFix = useRef<Fix | null>(null);
  const lastReroute = useRef(0);
  const busy = useRef(false);
  const avoid = useRef<Point[]>([]);
  const [avoiding, setAvoiding] = useState(false);
  const live = useRef({ status, destination, route, voice, stops, doneStops });
  live.current = { status, destination, route, voice, stops, doneStops };

  useEffect(() => {
    AsyncStorage.getItem(RECENTS_KEY).then((v) => { try { if (v) setRecents(JSON.parse(v)); } catch { /* ignora */ } });
    AsyncStorage.getItem(VOICE_KEY).then((v) => { if (v === '0') setVoiceState(false); });
    // tinha uma rota em andamento (app recarregou / abriu sem sinal): continua nela
    AsyncStorage.getItem(ACTIVE_KEY).then((v) => {
      if (!v || live.current.destination) return;
      try {
        const saved = JSON.parse(v) as SavedNav;
        if (!saved.route?.coords?.length || Date.now() - saved.at > ACTIVE_MAX_MS) { forgetRoute(); return; }
        avoid.current = saved.avoid ?? []; setAvoiding((saved.avoid ?? []).length > 0);
        navState.current = initialNavState();
        lastReroute.current = Date.now();
        setDestination(saved.dest);
        setStops(saved.stops?.length ? saved.stops : [saved.dest]);
        setDoneStops(saved.done ?? 0);
        setRoute(saved.route);
        setStatus('navigating');
        if (!isOnline()) setError(OFFLINE_TEXT);
      } catch { forgetRoute(); }
    });
  }, []);

  // tela não apaga enquanto navega
  const awake = useRef(false);
  useEffect(() => {
    const on = status === 'navigating' || status === 'rerouting';
    if (on && !awake.current) {
      awake.current = true;
      activateKeepAwakeAsync('navegacao').catch(() => { awake.current = false; });
    } else if (!on && awake.current) {
      awake.current = false;
      Promise.resolve().then(() => deactivateKeepAwake('navegacao')).catch(() => {});
    }
  }, [status]);

  const setVoice = useCallback((on: boolean) => {
    setVoiceState(on);
    AsyncStorage.setItem(VOICE_KEY, on ? '1' : '0');
    if (!on) Speech.stop();
  }, []);

  const calc = useCallback(async (dest: Place, from: Fix, reroute: boolean) => {
    if (busy.current) return;
    busy.current = true;
    lastReroute.current = Date.now();
    setStatus(reroute ? 'rerouting' : 'routing');
    setError(null);
    try {
      const r = buildRoute(await fetchRoute({ lat: from.lat, lon: from.lon, heading: from.heading ?? null }, dest, avoid.current));
      if (live.current.destination?.id !== dest.id) return; // cancelou no meio
      navState.current = initialNavState();
      setRoute(r);
      setStatus('navigating');
      keepRoute(dest, r, avoid.current, live.current.stops.length ? live.current.stops : [dest], live.current.doneStops);
      const first = navStep(r, navState.current, from);
      navState.current = first.state;
      setUpdate(first);
      say(reroute ? 'Rota recalculada.' : `Rota calculada. ${r.maneuvers[0]?.speak ?? ''}`, live.current.voice);
    } catch (e) {
      const code = e instanceof RoutingError ? e.message : 'rota_indisponivel';
      setError(code === 'sem_internet'
        ? (live.current.route ? OFFLINE_TEXT : 'Sem internet pra calcular a rota.')
        : routeErrorText(code));
      // no recálculo, continua mostrando a rota antiga até conseguir
      setStatus(live.current.route ? 'navigating' : 'idle');
      if (!live.current.route) { setDestination(null); setStops([]); }
    } finally {
      busy.current = false;
    }
  }, []);

  const begin = useCallback((list: Place[], from: Fix | null) => {
    const dest = list[0];
    if (!dest) return;
    // Safari só deixa falar depois de um toque: já fala aqui, no toque
    say(list.length > 1 ? `Roteiro com ${list.length} paradas. Calculando a rota.` : 'Calculando a rota.', live.current.voice);
    avoid.current = []; setAvoiding(false);
    live.current = { ...live.current, destination: dest, stops: list, doneStops: 0 };
    setDestination(dest);
    setStops(list);
    setDoneStops(0);
    setJustArrived(null);
    setRoute(null);
    setUpdate(null);
    setRecents((prev) => {
      const next = [dest, ...prev.filter((p) => p.id !== dest.id)].slice(0, 8);
      AsyncStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      return next;
    });
    const fix = from ?? lastFix.current;
    if (!fix) { setError('Esperando o GPS achar você…'); setStatus('routing'); return; }
    calc(dest, fix, false);
  }, [calc]);

  const start = useCallback((dest: Place, from: Fix | null) => begin([dest], from), [begin]);
  const startTrip = useCallback((places: Place[], from: Fix | null) => begin(places, from), [begin]);

  /** vai pra próxima parada (chegou ou pulou) */
  const advance = useCallback((arrivedAt: Place | null) => {
    const rest = live.current.stops.slice(1);
    const next = rest[0];
    if (!next) return false;
    const done = live.current.doneStops + 1;
    live.current = { ...live.current, destination: next, stops: rest, doneStops: done };
    avoid.current = []; setAvoiding(false);
    setStops(rest); setDoneStops(done); setDestination(next);
    setRoute(null); setUpdate(null);
    if (arrivedAt) {
      setJustArrived(arrivedAt.name);
      setTimeout(() => setJustArrived(null), 8000);
      say(`Chegou em ${arrivedAt.name}. Agora, ${next.name}.`, live.current.voice);
    } else {
      say(`Indo pra ${next.name}.`, live.current.voice);
    }
    const fix = lastFix.current;
    if (fix) calc(next, fix, false); else setStatus('routing');
    return true;
  }, [calc]);

  const addStop = useCallback((p: Place) => {
    if (!live.current.destination) { begin([p], lastFix.current); return; }
    const next = addTo(live.current.stops, p) as Place[];
    live.current = { ...live.current, stops: next };
    setStops(next);
    say(`Parada adicionada: ${p.name}.`, live.current.voice);
    const r = live.current.route;
    if (r && live.current.destination) keepRoute(live.current.destination, r, avoid.current, next, live.current.doneStops);
  }, [begin]);

  const stopRef = useRef<() => void>(() => {});
  const removeStop = useCallback((index: number) => {
    if (index === 0) { if (!advance(null)) stopRef.current(); return; }
    const next = removeFrom(live.current.stops, index) as Place[];
    live.current = { ...live.current, stops: next };
    setStops(next);
  }, [advance]);

  const moveStop = useCallback((index: number, dir: -1 | 1) => {
    if (index < 1 || index + dir < 1) return; // a parada atual fica onde está
    const next = moveIn(live.current.stops, index, dir) as Place[];
    live.current = { ...live.current, stops: next };
    setStops(next);
  }, []);

  const stop = useCallback(() => {
    Speech.stop();
    forgetRoute();
    avoid.current = []; setAvoiding(false);
    setStatus('idle');
    setDestination(null);
    setStops([]); setDoneStops(0); setJustArrived(null);
    setRoute(null);
    setUpdate(null);
    setError(null);
    navState.current = initialNavState();
  }, []);
  stopRef.current = stop;

  const onFix = useCallback((fix: Fix) => {
    lastFix.current = fix;
    if (isOnline()) setError((e) => (e === OFFLINE_TEXT ? null : e)); // sinal voltou
    const { status: st, destination: dest, route: r, voice: v } = live.current;
    if (!dest) return;
    if (st === 'routing' && !r && !busy.current) { calc(dest, fix, false); return; } // GPS chegou depois do toque
    if (!r || st === 'arrived') return;
    const u = navStep(r, navState.current, fix);
    navState.current = u.state;
    setUpdate(u);
    if (u.speak) say(u.speak, v);
    if (u.arrived) {
      // roteiro: chegou numa parada do meio, segue sozinho pra próxima
      if (live.current.stops.length > 1 && advance(dest)) return;
      setStatus('arrived'); forgetRoute(); return;
    }
    if (u.needsReroute && st === 'navigating' && Date.now() - lastReroute.current > MIN_REROUTE_MS) {
      // sem internet não adianta pedir rota nova: segue a guardada e tenta de novo quando voltar
      if (!isOnline()) { lastReroute.current = Date.now(); setError(OFFLINE_TEXT); return; }
      calc(dest, fix, true);
    }
  }, [calc, advance]);

  const findAlternative = useCallback(async (points: Point[]) => {
    const fix = lastFix.current, dest = live.current.destination;
    if (!fix || !dest || !points.length) return null;
    try {
      const r = buildRoute(await fetchRoute({ lat: fix.lat, lon: fix.lon, heading: fix.heading ?? null }, dest, points));
      return live.current.destination?.id === dest.id ? r : null;
    } catch { return null; }
  }, []);

  const switchToAlternative = useCallback((r: Route, points: Point[]) => {
    const fix = lastFix.current;
    if (!fix || !live.current.destination) return;
    avoid.current = points; setAvoiding(true);
    navState.current = initialNavState();
    setRoute(r);
    setStatus('navigating');
    keepRoute(live.current.destination, r, points, live.current.stops, live.current.doneStops);
    const first = navStep(r, navState.current, fix);
    navState.current = first.state;
    setUpdate(first);
    lastReroute.current = Date.now();
    say(`Rota trocada. ${r.maneuvers[0]?.speak ?? ''}`, live.current.voice);
  }, []);

  const speak = useCallback((text: string) => say(text, live.current.voice), []);

  const value = useMemo(() => ({ status, destination, stops, doneStops, justArrived, route, update, error, voice, recents, setVoice,
    start, startTrip, addStop, removeStop, moveStop, stop, onFix, findAlternative, switchToAlternative, speak, avoiding }),
    [status, destination, stops, doneStops, justArrived, route, update, error, voice, recents, setVoice, start, startTrip, addStop,
     removeStop, moveStop, stop, onFix, findAlternative, switchToAlternative, speak, avoiding]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNavigation(): NavContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNavigation fora do NavigationProvider');
  return c;
}

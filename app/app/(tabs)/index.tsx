// Mapa de navegação no visual de app de trânsito que o público já conhece (barra preta da manobra em cima,
// barra de chegada embaixo, rota roxa, botões redondos), com o carro montado na garagem e os avisos do Radar.
// Como no Waze: arrastar o mapa solta a câmera do carro; "Voltar pro carro" (ou 15 s parado, navegando) volta.
// Mapa gratuito: MapLibre + OpenFreeMap (ver src/lib/mapStyle.ts).
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { displayPoint, Glide } from '../../src/lib/glide.ts';
import { avoidPoints, blockingAhead, offerText, shouldOffer } from '../../src/lib/avoid.ts';
import type { Route } from '../../src/lib/nav.ts';
import { Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Camera, CarModel, Map as MapView, Marker, ReportsLayer, RouteLine } from '../../src/map';
import { specFromCar } from '../../src/lib/car3dTypes';
import { ManeuverIcon } from '../../src/components/ManeuverIcon';
import { useNavigation } from '../../src/lib/navigation';
import { lastKnownPosition, rememberPosition } from '../../src/lib/lastPosition';
import { formatArrival, formatDistance, formatDuration, nextObstacle, obstaclesOnRoute } from '../../src/lib/nav.ts';
import Svg, { Circle, Path } from 'react-native-svg';
import { CarMarker } from '../../src/components/CarMarker';
import { ProfileSheet } from '../../src/components/ProfileSheet';
import { CarChooser } from '../../src/components/CarChooser';
import { SupportNudge } from '../../src/components/SupportNudge';
import { useTabBarSpace } from '../../src/components/GlassTabBar';
import { ReportIcon } from '../../src/components/ReportIcon';
import { Speedometer } from '../../src/components/Speedometer';
import { isOverLimit, radarAhead, smoothKmh } from '../../src/lib/speed.ts';
import { db, type VisibleCar } from '../../src/lib/db';
import { useSession } from '../../src/lib/session';
import { useMapSettings } from '../../src/lib/mapSettings';
import { activeCount, filterCars, filterReports } from '../../src/lib/mapFilter.ts';
import { MapFilterSheet } from '../../src/components/MapFilterSheet';
import { MusicPlayer } from '../../src/components/MusicPlayer';
import { Icon } from '../../src/components/Icon';
import { useSavedPlaces } from '../../src/lib/useSavedPlaces';
import { toPlace } from '../../src/lib/savedPlaces.ts';
import { SwipeAway } from '../../src/components/SwipeAway';
import { googleMapsUrl, stopLabel, wazeUrl } from '../../src/lib/trip.ts';
import { useSosFeed } from '../../src/lib/useSosFeed';
import { sosKindText } from '../../src/lib/sos.ts';
import { useLocationSharing } from '../../src/lib/useLocationSharing';
import { markAreas } from '../../src/lib/markAreas';
import { cameraFor, gpsQuality, navZoom, resolveTheme } from '../../src/lib/mapCamera.ts';
import { useGlides } from '../../src/lib/useGlides';
import { oneway } from '../../src/lib/onewayData.ts';
import { clearanceFor } from '../../src/lib/fitment.ts';
import { kindInfo, type ReportKind } from '../../src/lib/reports.ts';
import { haversineM } from '../../src/lib/geo.ts';
import { buildMapStyle } from '../../src/lib/mapStyle.ts';
import { useMyConvoy } from '../../src/lib/useMyConvoy';
import { chrome, colors, fonts } from '../../src/theme/tokens.ts';

interface Report { id: string; kind: ReportKind; lat: number; lon: number; base_risk: number; status: string; speed_limit: number | null }
/** Avisos em cima da rota (com a distância desde o começo dela). */
async function loadOnRoute(route: Route): Promise<{ item: Report; along: number }[]> {
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  for (const c of route.coords) {
    minLat = Math.min(minLat, c.lat); maxLat = Math.max(maxLat, c.lat);
    minLon = Math.min(minLon, c.lon); maxLon = Math.max(maxLon, c.lon);
  }
  const m = 0.002;
  const { data } = await db.from('reports').select('id, kind, lat, lon, base_risk, status, speed_limit')
    .gte('lat', minLat - m).lte('lat', maxLat + m).gte('lon', minLon - m).lte('lon', maxLon + m)
    .limit(5000);
  return obstaclesOnRoute(route, (data ?? []) as Report[]);
}

interface MyCar { make?: string; model?: string; year?: number | null; fipe_version?: string | null; color: string; neon: string | null; ride_height_cm: number; suspension: string; body_type: string; tint: string; spoiler: boolean;
                 rim: number; camber_deg: number; wheel_position: string }

export default function Mapa() {
  const router = useRouter();
  const { profile } = useSession();
  const { camera, filter, setFilter } = useMapSettings();
  const [filterOpen, setFilterOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const saved = useSavedPlaces();
  const homeWork = saved.items.filter((x) => x.kind === 'casa' || x.kind === 'trabalho'); // só no mapa de quem salvou
  // no comboio a posição vai pro banco mesmo no modo fantasma (só quem está no comboio vê)
  const { convoy, alert: convoyAlertText } = useMyConvoy(!!profile);
  const share = !!profile && (profile.visibility !== 'ghost' || !!convoy);
  const nav = useNavigation();
  const navigating = nav.status !== 'idle';
  // navegando a barra de abas some: o painel de baixo sobe acima da barrinha do iPhone
  const insets = useSafeAreaInsets();
  const NAV_H = BOTTOM_NAV + insets.bottom;
  // parado: a barra de abas flutua por cima do mapa, então o que fica embaixo sobe esse tanto
  const tabSpace = useTabBarSpace();
  const IDLE_H = BOTTOM_IDLE + tabSpace;
  const { position, permission, retry } = useLocationSharing(share, null, navigating);
  // SOS: pedidos de ajuda abertos (o meu e os das minhas equipes)
  const sos = useSosFeed(!!profile, position);
  const [recenter, setRecenter] = useState(0);
  // câmera presa no carro (true) ou solta porque a pessoa está olhando o mapa (false)
  const [following, setFollowing] = useState(true);
  const [lastGesture, setLastGesture] = useState(0);
  const [fitKey, setFitKey] = useState(0);
  const onUserGesture = useCallback(() => { setFollowing(false); setLastGesture(Date.now()); }, []);
  const backToCar = useCallback(() => { setFollowing(true); setRecenter((n) => n + 1); }, []);
  // no navegador o desenho do carro gira junto com o mapa (Marker com rotation); no app, o próprio desenho gira
  const web = Platform.OS === 'web';
  const [routeReports, setRouteReports] = useState<{ item: Report; along: number }[]>([]);
  const [cars, setCars] = useState<VisibleCar[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(null); // carro tocado no mapa → cartão do perfil
  const [reports, setReports] = useState<Report[]>([]);
  const [myCar, setMyCar] = useState<MyCar | null>(null);
  const myCarSpec = useMemo(() => specFromCar(myCar, true), [myCar]);
  const cam = cameraFor(camera);
  // tema "auto": dia claro do nascer ao pôr do sol (confere a cada minuto)
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setClock(new Date()), 60_000); return () => clearInterval(t); }, []);
  const theme = resolveTheme(camera.theme, clock, null);
  const mapStyle = useMemo(() => buildMapStyle(theme), [theme]);
  const ui = theme === 'dia' ? chrome.dia : chrome.noite;
  const [menu, setMenu] = useState(false);
  const [tripOpen, setTripOpen] = useState(false); // roteiro: paradas, Waze, Google Maps
  // celular deitado: a barra da manobra fica na metade da esquerda e os avisos na da direita (sobra mapa no meio)
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH && winH < 560;

  const [carRev, setCarRev] = useState(0); // muda quando a pessoa escolhe com qual carro vai sair
  useFocusEffect(useCallback(() => {
    if (!profile) return;
    db.from('cars').select('color, neon, ride_height_cm, suspension, body_type, tint, spoiler, rim, camber_deg, wheel_position, make, model, year, fipe_version')
      .eq('owner_id', profile.id).eq('is_active', true).maybeSingle()
      .then(({ data }) => setMyCar(data as MyCar | null));
  }, [profile, carRev]));

  // carros visíveis: atualiza a cada 10 s
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await db.rpc('visible_cars', { p_city: null });
      if (alive && !error) setCars((data ?? []) as VisibleCar[]);
    };
    load();
    const t = setInterval(load, 10_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // avisos num raio de ~3 km
  const lat = position?.lat, lon = position?.lon;
  useEffect(() => {
    if (lat == null || lon == null) return;
    const d = 0.03;
    db.from('reports').select('id, kind, lat, lon, base_risk, status, speed_limit')
      .gte('lat', lat - d).lte('lat', lat + d).gte('lon', lon - d).lte('lon', lon + d)
      .limit(500)
      .then(({ data }) => setReports((data ?? []) as Report[]));
  }, [lat == null ? null : Math.round(lat * 200), lon == null ? null : Math.round(lon * 200)]);

  // cada leitura do GPS vai pra navegação (segue a rota, recalcula se sair)
  useEffect(() => {
    if (!position) return;
    rememberPosition(position);
    nav.onFix(position);
  }, [position]);

  // marca o quadrado (~22 km) onde a pessoa está: o servidor importa lombadas/radares de lá (qualquer região)
  const areaKey = lat == null || lon == null ? null : `${Math.floor(lat * 5)}_${Math.floor(lon * 5)}`;
  useEffect(() => {
    if (lat != null && lon != null) markAreas([{ lat, lon }]).catch(() => {});
  }, [areaKey]);

  // sinal do GPS: fraco (impreciso) ou perdido (sem leitura há 15 s)
  const lastFixAt = useRef(0);
  const [gps, setGps] = useState<'bom' | 'fraco' | 'perdido'>('bom');
  useEffect(() => { if (position) { lastFixAt.current = Date.now(); setGps(gpsQuality(position.accuracy, 0)); } }, [position]);
  useEffect(() => {
    const t = setInterval(() => { if (lastFixAt.current) setGps(gpsQuality(position?.accuracy ?? null, Date.now() - lastFixAt.current)); }, 3000);
    return () => clearInterval(t);
  }, [position]);

  // carrinho e câmera deslizam entre as leituras do GPS (sem trancos); navegando, em cima da rota
  const glide = useMemo(() => new Glide(), []);
  useEffect(() => {
    if (!position) return;
    const dp = displayPoint(position, navigating ? nav.route : null, nav.update?.state.hint ?? 0);
    // fora da navegação: em rua de mão única o carrinho vira pro sentido da rua (parado/devagar o GPS não diz a direção)
    glide.push(navigating ? dp : { ...dp, heading: oneway.fix({ lat: dp.lat, lon: dp.lon, heading: dp.heading, speed: position.speed }) }, performance.now());
  }, [position]);

  // obstáculos e radares em cima da rota inteira
  const route = nav.route;
  useEffect(() => {
    if (!route) { setRouteReports([]); return; }
    let alive = true;
    loadOnRoute(route).then((r) => { if (alive) setRouteReports(r); });
    return () => { alive = false; };
  }, [route]);
  // navegando, o mapa mostra só os avisos em cima da rota (menos poluição, como nos apps de GPS)
  const mapReports = useMemo(
    () => filterReports(navigating && route && routeReports.length ? routeReports.map((o) => o.item) : reports, filter),
    [navigating, route, routeReports, reports, filter]);

  // ---- rota que desvia do que pega no carro: o app acha e PERGUNTA (nunca troca sozinho) ----
  const [offer, setOffer] = useState<{ route: Route; points: { lat: number; lon: number }[]; extra_s: number; avoided: number; total: number } | null>(null);
  const askedFor = useRef<string | null>(null); // uma pergunta por destino
  useEffect(() => {
    const dest = nav.destination, along = nav.update?.snap.along, remaining = nav.update?.remaining_s;
    if (nav.status !== 'navigating' || !dest || !route || !myCar || nav.avoiding || along == null || remaining == null) return;
    if (askedFor.current === dest.id || !routeReports.length) return;
    const blocking = blockingAhead(routeReports, myCar, along);
    if (!blocking.length) return;
    askedFor.current = dest.id;
    let alive = true;
    const t = setTimeout(async () => { // o servidor público de rotas pede 1 pedido por segundo
      const points = avoidPoints(blocking);
      const alt = await nav.findAlternative(points);
      if (!alive || !alt) return;
      const altBlocking = blockingAhead(await loadOnRoute(alt), myCar, 0);
      if (!alive) return;
      const d = shouldOffer({ blocking: blocking.length, remaining_s: remaining }, { blocking: altBlocking.length, time_s: alt.time_s });
      if (!d.offer) return;
      const o = { route: alt, points, extra_s: d.extra_s, avoided: d.avoided, total: blocking.length };
      setOffer(o);
      nav.speak(offerText(o).speak);
    }, 1500);
    return () => { alive = false; clearTimeout(t); };
  }, [nav.status, nav.destination, route, routeReports, myCar, nav.avoiding]);
  // sem resposta em 30 s: mantém o caminho; parou a navegação: some
  useEffect(() => {
    if (!offer) return;
    const t = setTimeout(() => setOffer(null), 30_000);
    return () => clearTimeout(t);
  }, [offer]);
  useEffect(() => { if (!navigating) { setOffer(null); askedFor.current = null; setTripOpen(false); } }, [navigating]);

  // avisos que a pessoa arrastou pra cima (some aquele; o próximo continua aparecendo)
  const [hiddenAlerts, setHiddenAlerts] = useState<Set<string>>(() => new Set());
  const hideAlert = useCallback((id: string) => setHiddenAlerts((old) => new Set(old).add(id)), []);
  useEffect(() => { if (!navigating) setHiddenAlerts(new Set()); }, [navigating]);

  // na navegação: o próximo obstáculo da rota (até 300 m) que pega no meu carro, ou radar
  const routeAlert = useMemo(() => {
    const along = nav.update?.snap.along;
    if (!route || along == null) return null;
    const ahead = routeReports.filter((o) => {
      if (hiddenAlerts.has(o.item.id)) return false;
      if (o.item.kind === 'radar' || o.item.kind === 'blitz') return true;
      if (!myCar) return o.item.base_risk >= 2;
      return clearanceFor(myCar.ride_height_cm, o.item.base_risk, [], myCar.suspension as never) !== 'passa';
    });
    const n = nextObstacle(ahead, along, 300);
    if (!n) return null;
    const c = n.item.kind === 'radar' || n.item.kind === 'blitz' ? 'aviso'
      : myCar ? clearanceFor(myCar.ride_height_cm, n.item.base_risk, [], myCar.suspension as never) : 'raspa';
    return { r: n.item, dist: n.distance_m, c };
  }, [route, routeReports, nav.update, myCar, hiddenAlerts]);

  // aviso mais perto (até 250 m) que pega no meu carro
  const nearAlert = useMemo(() => {
    if (navigating || !position || !myCar) return null;
    let best: { r: Report; dist: number; c: string } | null = null;
    for (const r of reports) {
      if (r.kind === 'radar' || r.kind === 'blitz' || hiddenAlerts.has(r.id)) continue;
      const dist = haversineM(position.lat, position.lon, r.lat, r.lon);
      if (dist > 250) continue;
      const c = clearanceFor(myCar.ride_height_cm, r.base_risk, [], myCar.suspension as never);
      if (c === 'passa') continue;
      if (!best || dist < best.dist) best = { r, dist, c };
    }
    return best;
  }, [navigating, position, reports, myCar, hiddenAlerts]);
  const alert = routeAlert ?? nearAlert;

  // velocímetro: sua velocidade (suavizada) e o radar com velocidade logo à frente
  const [kmh, setKmh] = useState<number | null>(null);
  useEffect(() => { if (position) setKmh((k) => smoothKmh(k, position.speed)); }, [position]);
  const speedRadar = useMemo(() => {
    if (!position) return null;
    const along = nav.update?.snap.along;
    if (route && along != null && nav.status === 'navigating') {
      const n = nextObstacle(routeReports.filter((o) => o.item.kind === 'radar' && o.item.speed_limit != null), along, 500);
      return n ? { limit: n.item.speed_limit as number, dist: n.distance_m } : null;
    }
    const r = radarAhead(reports, position, position.heading, 400);
    return r ? { limit: r.radar.speed_limit as number, dist: r.dist } : null;
  }, [position, route, routeReports, nav.update, nav.status, reports]);
  const over = isOverLimit(kmh, speedRadar?.limit);

  // navegando com o mapa solto: volta pro carro sozinho depois de 15 s sem mexer (igual ao Waze)
  useEffect(() => {
    if (following || !navigating) return;
    const t = setTimeout(backToCar, 15_000);
    return () => clearTimeout(t);
  }, [following, navigating, lastGesture, fitKey, backToCar]);
  // começou uma navegação nova: câmera volta pro carro
  useEffect(() => { if (nav.status === 'routing') setFollowing(true); }, [nav.status]);
  const next = nav.update?.next;
  // rua em que você está agora (a da manobra anterior à próxima)
  const street = route && next ? route.maneuvers[next.index - 1]?.street || route.maneuvers[0]?.street || '' : '';
  const others = useMemo(() => cars.filter((c) => c.user_id !== profile?.id), [cars, profile?.id]);
  // o que o filtro deixa aparecer no mapa (o contador da Cena continua contando todo mundo)
  const shownCars = useMemo(() => filterCars(others, filter), [others, filter]);
  const nFilter = activeCount(filter);
  const glideOf = useGlides(others);
  const picked = others.find((c) => c.user_id === pickedId) ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <MapView style={{ flex: 1 }} mapStyle={mapStyle} logo={false} compass={false}
           attribution attributionPosition={{ top: 150, right: 4 }} onPress={() => setPickedId(null)}>
        <Camera
          key={`camera-${recenter}`}
          trackUserLocation={camera.threeD || navigating ? 'course' : 'default'}
          zoom={navigating ? navZoom(Math.max(cam.zoom, 16.5), kmh, nav.update?.next?.distance_m ?? null) : cam.zoom}
          pitch={cam.pitch}
          duration={600}
          follow={position}
          glide={web ? glide : null}
          following={following}
          onUserGesture={onUserGesture}
          fitCoords={route?.coords ?? null}
          fitKey={fitKey}
          padTop={navigating ? 240 : 120}
        />

        {route && <RouteLine coords={route.coords} route={route} trim={web ? glide : null} />}

        <ReportsLayer reports={mapReports} />

        {/* todo mundo que o banco libera (visible_cars cuida de fantasma, equipe, zona privada e atraso) */}
        {shownCars.map((c) => web ? (
          <React.Fragment key={c.user_id}>
            <Marker id={`carro-${c.user_id}`} lngLat={[c.lon, c.lat]} glide={glideOf(c)}>
              <Pressable onPress={() => setPickedId(c.user_id)} accessibilityRole="button" accessibilityLabel={`Ver perfil de @${c.username}`} hitSlop={8}>
                <CarModel spec={specFromCar(c.car)} glide={glideOf(c)} heading={c.heading} size={66} night={theme !== 'dia'}
                          fallback={<CarMarker color={c.car?.color} neon={c.car?.neon} heading={c.heading} approximate={c.approximate}
                                               body={c.car?.body_type} tint={c.car?.tint} spoiler={c.car?.spoiler} />} />
              </Pressable>
            </Marker>
            <Marker id={`nome-${c.user_id}`} lngLat={[c.lon, c.lat]} glide={glideOf(c)}>
              <View style={{ paddingBottom: 64 }} pointerEvents="none">
                <Text style={[s.carLabel, c.same_crew && s.carLabelCrew]}>@{c.username}</Text>
              </View>
            </Marker>
          </React.Fragment>
        ) : (
          <Marker key={c.user_id} id={`carro-${c.user_id}`} lngLat={[c.lon, c.lat]}>
            <Pressable onPress={() => setPickedId(c.user_id)} accessibilityRole="button" accessibilityLabel={`Ver perfil de @${c.username}`} hitSlop={8}>
              <CarMarker color={c.car?.color} neon={c.car?.neon} heading={c.heading} label={`@${c.username}`}
                         sameCrew={c.same_crew} approximate={c.approximate}
                         body={c.car?.body_type} tint={c.car?.tint} spoiler={c.car?.spoiler} />
            </Pressable>
          </Marker>
        ))}

        {homeWork.map((x) => (
          <Marker key={`lugar-${x.id}`} id={`lugar-${x.id}`} lngLat={[x.lon, x.lat]}>
            <Pressable onPress={() => { if (!navigating) nav.start(toPlace(x), lastKnownPosition()); }} accessibilityRole="button" hitSlop={8}
                       accessibilityLabel={navigating ? x.name : `Ir para ${x.name}`} style={s.placePin}>
              <Icon name={x.kind === 'casa' ? 'home' : 'work'} size={18} color={colors.ink} stroke={2.2} />
            </Pressable>
          </Marker>
        ))}

        {sos.items.map((x) => (
          <Marker key={`sos-${x.id}`} id={`sos-${x.id}`} lngLat={[x.lon, x.lat]}>
            <Pressable onPress={() => router.push({ pathname: '/sos/[id]', params: { id: x.id } })} accessibilityRole="button"
                       accessibilityLabel={`SOS de @${x.username}`} hitSlop={8} style={s.sosPin}>
              <Text style={s.sosPinText}>SOS</Text>
            </Pressable>
          </Marker>
        ))}

        {position && (
          // carro em 3D, visto do mesmo ângulo do mapa (não achata quando o mapa inclina)
          <Marker id="meu-carro" lngLat={[position.lon, position.lat]} glide={web ? glide : null}>
            <CarModel spec={myCarSpec} glide={web ? glide : null} heading={position.heading} size={92} night={theme !== 'dia'}
                      fallback={<CarMarker me color={myCar?.color} neon={myCar?.neon} heading={position.heading}
                                           body={myCar?.body_type} tint={myCar?.tint} spoiler={myCar?.spoiler} />} />
          </Marker>
        )}
      </MapView>

      {/* ---------- em cima ---------- */}
      {navigating ? (
        <View style={[s.maneuver, { paddingTop: insets.top + 14 },
                      landscape && { right: '50%', paddingTop: insets.top + 8, paddingBottom: 10, borderBottomRightRadius: 18 }]}
              accessibilityLiveRegion="polite">
          {nav.status === 'routing' || !next ? (
            <Text style={s.maneuverStreet}>{nav.status === 'routing'
              ? (!position ? 'Esperando o GPS achar você… (libere a localização se o navegador perguntar)' : 'Calculando a rota…')
              : nav.status === 'arrived' ? 'Você chegou' : 'Siga a rota'}</Text>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <ManeuverIcon kind={next.maneuver.kind} size={46} color={chrome.bannerText} />
              <View style={{ flex: 1 }}>
                <Text style={s.maneuverDist}>{formatDistance(next.distance_m)}</Text>
                <Text style={s.maneuverStreet} numberOfLines={1}>{next.maneuver.street || next.maneuver.text}</Text>
              </View>
            </View>
          )}
          {nav.status === 'rerouting' && <Text style={s.rerouting}>Recalculando a rota…</Text>}
          {nav.status === 'navigating' && nav.update?.after && next && next.distance_m < 400 && (
            <Text style={s.after} numberOfLines={1}>Depois: {nav.update.after.text}</Text>
          )}
        </View>
      ) : (
        <>
          <Pressable style={[s.round, s.menuBtn, { top: insets.top + 12, backgroundColor: ui.button, borderColor: ui.border }]} onPress={() => setMenu((m) => !m)}
                     accessibilityRole="button" accessibilityLabel="Menu do mapa" accessibilityState={{ expanded: menu }}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={ui.icon} strokeWidth={2.2} strokeLinecap="round">
              <Path d="M4 7h16M4 12h16M4 17h16" />
            </Svg>
          </Pressable>
          <Pressable style={[s.round, s.menuBtn, { top: insets.top + 68, backgroundColor: nFilter ? colors.neon : ui.button,
                                                   borderColor: nFilter ? colors.neon : ui.border }]}
                     onPress={() => { setMenu(false); setFilterOpen(true); }}
                     accessibilityRole="button" accessibilityLabel={nFilter ? `Filtrar o mapa, ${nFilter} filtros ligados` : 'Filtrar o mapa'}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={nFilter ? colors.ink : ui.icon} strokeWidth={2.2}
                 strokeLinecap="round" strokeLinejoin="round">
              <Path d="M4 6h16M7 12h10M10 18h4" />
            </Svg>
          </Pressable>
          <Pressable style={[s.cenaPill, { top: insets.top + 16, backgroundColor: ui.button, borderColor: ui.border }]} onPress={() => router.push('/cena')}
                     accessibilityRole="button" accessibilityLabel={`Abrir a Cena ao vivo, ${others.length} carros no mapa`}>
            <View style={[s.dot, { backgroundColor: share ? '#3DDC84' : ui.sub }]} />
            <Text style={[s.cenaText, { color: ui.text }]}>Cena ao vivo · {others.length + (position ? 1 : 0)}</Text>
          </Pressable>
          <Pressable style={[s.musicBtn, { top: insets.top + (convoy ? 108 : 62), backgroundColor: ui.button, borderColor: ui.border }]}
                     onPress={() => { setMenu(false); setMusicOpen(true); }} accessibilityRole="button" accessibilityLabel="Música: Spotify">
            <Icon name="music" size={17} color={ui.icon} stroke={2} />
          </Pressable>
          {convoy && (
            <Pressable style={[s.cenaPill, { top: insets.top + 62, backgroundColor: convoyAlertText ? 'rgba(28,18,6,0.95)' : ui.button,
                                             borderColor: convoyAlertText ? colors.warn : ui.border, maxWidth: 260 }]}
                       onPress={() => router.push({ pathname: '/comboio/[id]', params: { id: convoy.id } })}
                       accessibilityRole="button" accessibilityLabel={`Abrir o comboio ${convoy.title}`}>
              <View style={[s.dot, { backgroundColor: convoyAlertText ? colors.warn : colors.neon }]} />
              <Text style={[s.cenaText, { color: convoyAlertText ? '#FFB070' : ui.text }]} numberOfLines={1}>
                {convoyAlertText ?? `Comboio · ${convoy.members} ${convoy.members === 1 ? 'carro' : 'carros'}`}
              </Text>
            </Pressable>
          )}
          {menu && (
            <View style={[s.menu, { top: insets.top + 64, backgroundColor: ui.panel, borderColor: ui.border }]}>
              <Text style={[s.menuHead, { color: ui.sub }]}>
                {share ? (profile?.visibility === 'scene' ? 'Você aparece na Cena ao vivo' : 'Você aparece só pra sua equipe') : 'Modo fantasma: ninguém te vê'}
              </Text>
              {[
                { l: 'Favoritos, casa e trabalho', to: '/favoritos' },
                { l: 'Quem vê meu carro', to: '/visibilidade' },
                { l: 'Visual e câmera do mapa', to: '/camera-mapa' },
                { l: 'Cena ao vivo', to: '/cena' },
                { l: 'Garagem (meu carro)', to: '/garagem' },
                { l: 'Como usar o app', to: '/tutorial' },
                { l: 'Sugestões e dúvidas', to: '/fale-conosco' },
                { l: 'Ajude o desenvolvedor', to: '/apoie' },
              ].map((o) => (
                <Pressable key={o.to} style={s.menuItem} onPress={() => { setMenu(false); router.push(o.to as never); }} accessibilityRole="button">
                  <Text style={[s.menuText, { color: ui.text }]}>{o.l}</Text>
                </Pressable>
              ))}
              {/* SOS fica aqui (escondido no menu) pra ninguém apertar sem querer */}
              {!sos.mine && (
                <Pressable style={[s.menuItem, s.menuSos]} onPress={() => { setMenu(false); router.push('/sos-pedir'); }}
                           accessibilityRole="button" accessibilityLabel="SOS: pedir ajuda pras minhas equipes">
                  <Text style={[s.menuText, { color: colors.danger }]}>SOS · pedir ajuda</Text>
                </Pressable>
              )}
            </View>
          )}
        </>
      )}

      {(permission === 'denied' || permission === 'unavailable') && (
        <Pressable style={[s.info, { top: navigating ? 150 : 108, backgroundColor: ui.panel, borderColor: ui.border }]} onPress={retry} accessibilityRole="button">
          <Text style={[s.infoText, { color: ui.text, fontWeight: '700' }]}>
            {permission === 'denied' ? 'Localização bloqueada' : 'Não achei sua localização'}
          </Text>
          <Text style={[s.infoText, { color: ui.text }]}>
            {permission === 'denied'
              ? 'Libere a localização pra este site: no iPhone, Ajustes > Privacidade > Serviços de Localização > Safari (ou Chrome) > "Durante o uso". No Android, toque no cadeado ao lado do endereço > Permissões > Local. Depois toque aqui.'
              : 'Confira se o GPS do celular está ligado e toque aqui pra tentar de novo.'}
          </Text>
        </Pressable>
      )}

      {gps !== 'bom' && permission === 'granted' && (
        <View style={[s.gpsPill, { top: navigating ? 150 : 108, backgroundColor: ui.panel, borderColor: colors.warn }]} pointerEvents="none"
              accessibilityLiveRegion="polite">
          <Text style={[s.gpsText, { color: ui.text }]}>{gps === 'perdido' ? 'Sem sinal de GPS' : 'GPS fraco'}</Text>
        </View>
      )}

      {alert && (
        // arrastar pra cima tira o aviso do mapa (o X faz o mesmo)
        <SwipeAway key={alert.r.id} onDismiss={() => hideAlert(alert.r.id)}
                   style={[s.banner, { top: navigating ? (landscape ? insets.top + 8 : 150) : 108 }, landscape && navigating && { left: '52%' }, web ? ({ touchAction: 'none', cursor: 'grab' } as object) : null]}>
          <View style={s.grip} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite">
            <ReportIcon kind={alert.r.kind} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.bannerTitle}>
                {kindInfo(alert.r.kind).label}{alert.r.kind === 'radar' && alert.r.speed_limit ? ` ${alert.r.speed_limit} km/h` : ''} em {formatDistance(alert.dist)}
              </Text>
              <Text style={s.bannerText}>
                {alert.c === 'aviso' ? (alert.r.kind === 'blitz' ? 'Blitz avisada pela comunidade.' : 'Respeite a velocidade da via.')
                  : alert.c === 'nao_passa' ? 'Seu carro não passa aqui. Desvie.' : myCar?.suspension === 'ar'
                  ? 'Raspa: sobe a suspensão antes.' : 'Seu carro raspa aqui. Passa devagar ou desvia.'}
              </Text>
            </View>
            <Pressable onPress={() => hideAlert(alert.r.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Tirar esse aviso do mapa"
                       style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#FFB070" strokeWidth={2.6} strokeLinecap="round">
                <Path d="M6 6l12 12M18 6 6 18" />
              </Svg>
            </Pressable>
          </View>
        </SwipeAway>
      )}

      {offer && (() => {
        const t = offerText(offer);
        return (
          <View style={[s.offer, { bottom: NAV_H + 58, backgroundColor: ui.panel, borderColor: colors.warn }]} accessibilityLiveRegion="polite">
            <Text style={[s.offerTitle, { color: ui.text }]}>{t.title}</Text>
            <Text style={[s.offerText, { color: ui.sub }]}>{t.detail}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Pressable style={[s.offerBtn, { borderColor: ui.border }]} onPress={() => setOffer(null)} accessibilityRole="button">
                <Text style={[s.offerBtnText, { color: ui.text }]}>Manter caminho</Text>
              </Pressable>
              <Pressable style={[s.offerBtn, { backgroundColor: colors.warn, borderColor: colors.warn }]} accessibilityRole="button"
                         onPress={() => { nav.switchToAlternative(offer.route, offer.points); setOffer(null); }}>
                <Text style={[s.offerBtnText, { color: colors.ink }]}>Trocar rota</Text>
              </Pressable>
            </View>
          </View>
        );
      })()}

      {navigating && convoy && !!convoyAlertText && (
        <Pressable style={[s.gpsPill, { top: 206, left: 12, right: undefined, backgroundColor: 'rgba(28,18,6,0.95)', borderColor: colors.warn }]}
                   onPress={() => router.push({ pathname: '/comboio/[id]', params: { id: convoy.id } })} accessibilityRole="alert">
          <Text style={[s.gpsText, { color: '#FFB070' }]} numberOfLines={1}>Comboio: {convoyAlertText}</Text>
        </Pressable>
      )}

      {!!nav.error && nav.status !== 'routing' && (
        <Pressable style={[s.info, { top: navigating ? 150 : 108, backgroundColor: ui.panel, borderColor: ui.border }]} accessibilityRole="alert"
                   // navegando (ex.: sem internet, seguindo a rota guardada) o aviso não encerra a rota
                   onPress={() => { if (!navigating) nav.stop(); }} disabled={navigating}>
          <Text style={[s.infoText, { color: ui.text }]}>{nav.error}</Text>
        </Pressable>
      )}

      {/* ---------- embaixo ---------- */}
      {/* nome da rua em que você está (navegando) */}
      {navigating && !!street && nav.status !== 'arrived' && (
        // entre o velocímetro e o botão de avisar, sem encostar neles em tela estreita
        <View style={{ position: 'absolute', left: 88, right: 88, bottom: NAV_H + 10, alignItems: 'center' }} pointerEvents="none">
          <View style={s.streetPill}>
            <Text style={s.streetText} numberOfLines={1}>{street}</Text>
          </View>
        </View>
      )}

      {position && (
        <View style={[s.speedo, { bottom: (navigating ? NAV_H : IDLE_H) + 12 }]} pointerEvents="none">
          <Speedometer kmh={kmh} limit={speedRadar?.limit} over={over} radarDist={speedRadar?.dist} theme={ui} />
        </View>
      )}

      {/* avisar (amarelo, embaixo à direita) */}
      <Pressable style={[s.reportBtn, { bottom: (navigating ? NAV_H : IDLE_H) + 12 }]} onPress={() => router.push('/radar')}
                 accessibilityRole="button" accessibilityLabel="Avisar buraco, lombada, radar, blitz">
        <Svg width={34} height={34} viewBox="0 0 24 24">
          <Path d="M12 3.2 22 20.5H2Z" fill="#14171C" stroke="#14171C" strokeWidth={1.4} strokeLinejoin="round" />
          <Path d="M12 10v6M9 13h6" stroke={chrome.report} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      </Pressable>

      {/* minha localização / voltar pro carro, e ver a rota inteira */}
      {following ? (
        <Pressable style={[s.round, s.sideBtn, { bottom: (navigating ? NAV_H : IDLE_H) + 86, backgroundColor: ui.button, borderColor: ui.border }]}
                   accessibilityRole="button" accessibilityLabel="Ir pra minha localização"
                   onPress={() => { if (!position) retry(); backToCar(); }}>
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={position ? chrome.locate : ui.sub} strokeWidth={2.2}>
            <Circle cx={12} cy={12} r={4} /><Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </Svg>
        </Pressable>
      ) : (
        <Pressable style={[s.backBtn, { bottom: (navigating ? NAV_H : IDLE_H) + 86 }]} accessibilityRole="button"
                   accessibilityLabel="Voltar pro carro" onPress={() => { if (!position) retry(); backToCar(); }}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="#FFFFFF"><Path d="M12 2 20 21 12 17 4 21Z" /></Svg>
          <Text style={s.backText}>Voltar pro carro</Text>
        </Pressable>
      )}
      {navigating && route && (
        <Pressable style={[s.round, s.sideBtn, { bottom: NAV_H + 146, backgroundColor: ui.button, borderColor: ui.border }]}
                   accessibilityRole="button" accessibilityLabel="Ver a rota inteira"
                   onPress={() => { setFollowing(false); setFitKey((n) => n + 1); }}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={ui.icon} strokeWidth={2} strokeLinecap="round">
            <Circle cx={6} cy={18} r={2.5} /><Circle cx={18} cy={6} r={2.5} /><Path d="M8 16c4-1 2-7 8-8" strokeDasharray="2 3" />
          </Svg>
        </Pressable>
      )}

      {navigating ? (
        <View style={[s.navPanel, { height: NAV_H, paddingBottom: 10 + insets.bottom, backgroundColor: ui.panel, borderColor: ui.border }]}>
          <Pressable style={[s.round, s.panelBtn, { backgroundColor: tripOpen ? colors.neon : ui.button, borderColor: tripOpen ? colors.neon : ui.border }]}
                     onPress={() => setTripOpen((o) => !o)}
                     accessibilityRole="button" accessibilityLabel="Roteiro: paradas, Waze e Google Maps" accessibilityState={{ expanded: tripOpen }}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={tripOpen ? colors.ink : ui.icon} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <Circle cx={6} cy={18} r={2.2} /><Circle cx={18} cy={6} r={2.2} /><Path d="M8 16.5c3-1 1.5-6.5 8-8.5" />
            </Svg>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            {nav.status === 'arrived' ? (
              <>
                <Text style={[s.etaBig, { color: ui.text }]}>Chegou!</Text>
                <Text style={[s.etaSmall, { color: ui.sub }]} numberOfLines={1}>{nav.destination?.name}</Text>
              </>
            ) : (
              <>
                <Text style={[s.etaBig, { color: ui.text }]}>{nav.update ? formatArrival(new Date(), nav.update.remaining_s) : '--:--'}</Text>
                <Text style={[s.etaSmall, { color: ui.sub }]} numberOfLines={1}>
                  {nav.update ? `${formatDuration(nav.update.remaining_s)} · ${formatDistance(nav.update.remaining_m)}` : nav.destination?.name}
                </Text>
                {!!stopLabel(nav.doneStops, nav.doneStops + nav.stops.length) && (
                  <Text style={[s.etaSmall, { color: colors.route, fontSize: 12 }]} numberOfLines={1}>
                    {stopLabel(nav.doneStops, nav.doneStops + nav.stops.length)} · {nav.destination?.name}
                  </Text>
                )}
              </>
            )}
          </View>
          <Pressable style={[s.round, s.panelBtn, { backgroundColor: ui.button, borderColor: ui.border }]} onPress={() => nav.setVoice(!nav.voice)}
                     accessibilityRole="switch" accessibilityState={{ checked: nav.voice }} accessibilityLabel="Voz da navegação">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={ui.icon} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M4 9v6h4l5 4V5L8 9Z" fill={ui.icon} />
              {nav.voice ? <Path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /> : <Path d="m16 9 5 6M21 9l-5 6" />}
            </Svg>
          </Pressable>
          <Pressable style={[s.round, s.panelBtn, { backgroundColor: colors.danger, borderColor: colors.danger }]} onPress={nav.stop}
                     accessibilityRole="button" accessibilityLabel={nav.status === 'arrived' ? 'Fechar navegação' : 'Encerrar navegação'}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round">
              <Path d="M6 6l12 12M18 6 6 18" />
            </Svg>
          </Pressable>
        </View>
      ) : (
        <Pressable style={[s.searchBar, { bottom: tabSpace + 10, backgroundColor: ui.panel, borderColor: ui.border }]} onPress={() => router.push('/destino')}
                   accessibilityRole="search" accessibilityLabel="Para onde? Buscar destino">
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={ui.icon} strokeWidth={2.2} strokeLinecap="round">
            <Circle cx={11} cy={11} r={7} /><Path d="m20 20-3.5-3.5" />
          </Svg>
          <Text style={[s.searchText, { color: ui.sub }]}>Para onde?</Text>
        </Pressable>
      )}
      {(sos.others[0] || sos.mine) && (() => {
        const x = sos.others[0] ?? sos.mine!;
        const d = position ? haversineM(position.lat, position.lon, x.lat, x.lon) : null;
        return (
          <Pressable style={[s.sosBar, { bottom: (navigating ? NAV_H : IDLE_H) + 150 }, landscape && { left: '52%' }]} accessibilityRole="alert"
                     onPress={() => router.push({ pathname: '/sos/[id]', params: { id: x.id } })}>
            <Text style={s.sosBarTitle} numberOfLines={1}>
              {x.mine ? `Seu SOS está ativo · ${x.responders} indo` : `SOS: @${x.username} · ${sosKindText(x.kind)}`}
            </Text>
            <Text style={s.sosBarText} numberOfLines={1}>
              {x.mine ? 'Toque pra ver quem está indo ou encerrar' : `${d != null ? `${formatDistance(d)} de você · ` : ''}toque pra ver onde`}
              {sos.others.length > 1 ? ` · +${sos.others.length - 1}` : ''}
            </Text>
          </Pressable>
        );
      })()}

      {navigating && !!nav.justArrived && (
        <View style={[s.info, { top: landscape ? insets.top + 8 : 150, left: landscape ? '52%' : 14, backgroundColor: ui.panel, borderColor: colors.route }]}
              accessibilityLiveRegion="polite" pointerEvents="none">
          <Text style={[s.infoText, { color: ui.text, fontWeight: '800' }]}>Chegou em {nav.justArrived}</Text>
          <Text style={[s.infoText, { color: ui.sub }]}>Seguindo pra próxima parada: {nav.destination?.name}</Text>
        </View>
      )}

      {navigating && tripOpen && (() => {
        const next = nav.destination;
        const gmaps = googleMapsUrl(nav.stops, position);
        return (
          <View style={[s.trip, { bottom: NAV_H + 10, backgroundColor: ui.panel, borderColor: ui.border }, landscape && { left: '50%' }]}>
            <Text style={[s.tripHead, { color: ui.sub }]}>
              {nav.stops.length > 1 ? `ROTEIRO · ${nav.stops.length} PARADAS FALTANDO` : 'DESTINO'}
            </Text>
            {nav.stops.slice(0, 4).map((p, i) => (
              <Text key={p.id} style={[s.tripStop, { color: i === 0 ? ui.text : ui.sub }]} numberOfLines={1}>
                {i + 1}. {p.name}
              </Text>
            ))}
            {nav.stops.length > 4 && <Text style={[s.tripStop, { color: ui.sub }]}>+ {nav.stops.length - 4} paradas</Text>}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Pressable style={[s.tripBtn, { borderColor: ui.border, backgroundColor: ui.button }]} accessibilityRole="button"
                         onPress={() => { setTripOpen(false); router.push('/destino'); }}>
                <Text style={[s.tripBtnText, { color: ui.text }]}>+ Parada</Text>
              </Pressable>
              {next && (
                <Pressable style={[s.tripBtn, { borderColor: chrome.locate, backgroundColor: chrome.locate }]} accessibilityRole="link"
                           accessibilityLabel={`Abrir no Waze até ${next.name}`}
                           onPress={() => { setTripOpen(false); Linking.openURL(wazeUrl(next)).catch(() => {}); }}>
                  <Text style={[s.tripBtnText, { color: '#FFFFFF' }]}>Waze</Text>
                </Pressable>
              )}
              {gmaps && (
                <Pressable style={[s.tripBtn, { borderColor: ui.border, backgroundColor: ui.button }]} accessibilityRole="link"
                           accessibilityLabel="Abrir no Google Maps com todas as paradas"
                           onPress={() => { setTripOpen(false); Linking.openURL(gmaps).catch(() => {}); }}>
                  <Text style={[s.tripBtnText, { color: ui.text }]}>Google Maps</Text>
                </Pressable>
              )}
            </View>
            <Text style={[s.tripNote, { color: ui.sub }]}>
              O Waze abre no próximo destino{nav.stops.length > 1 ? '; ao chegar, volte aqui e toque em Waze de novo pro seguinte' : ''}.
              Com o Waze na frente o celular não manda sua posição pro Marcha: volte pro app e ela continua.
            </Text>
          </View>
        );
      })()}

      {picked && (
        <ProfileSheet key={picked.user_id} username={picked.username} car={picked.car} updatedAt={picked.updated_at}
                      statusHighlight={picked.same_crew} onClose={() => setPickedId(null)}
                      bottom={(navigating ? NAV_H : IDLE_H) + 10}
                      status={picked.same_crew ? 'SUA EQUIPE' : picked.approximate ? 'REGIÃO APROXIMADA' : undefined} />
      )}
      <CarChooser ownerId={profile?.id} onChosen={() => setCarRev((r) => r + 1)} />
      <SupportNudge enabled={!navigating && !picked && !filterOpen && !menu} bottom={IDLE_H} />
      <MusicPlayer open={musicOpen} onClose={() => setMusicOpen(false)} />
      <MapFilterSheet visible={filterOpen} filter={filter} onChange={setFilter} onClose={() => setFilterOpen(false)} />
    </View>
  );
}

// altura das barras de baixo (o resto se posiciona em cima delas)
const BOTTOM_NAV = 86;
const BOTTOM_IDLE = 72;

const s = StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center', borderWidth: 1,
           shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  menuBtn: { position: 'absolute', top: 48, left: 14, width: 46, height: 46, borderRadius: 23 },
  musicBtn: { position: 'absolute', right: 14, width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cenaPill: { position: 'absolute', top: 52, right: 14, height: 38, borderRadius: 19, borderWidth: 1, paddingHorizontal: 14,
              flexDirection: 'row', alignItems: 'center', gap: 8,
              shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  cenaText: { fontSize: 13, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  menu: { position: 'absolute', top: 100, left: 14, width: 250, borderRadius: 18, borderWidth: 1, paddingVertical: 6,
          shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  menuHead: { fontSize: 12, paddingHorizontal: 14, paddingVertical: 8 },
  menuItem: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 14 },
  menuText: { fontSize: 15, fontWeight: '600' },
  menuSos: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  maneuver: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 46, paddingBottom: 14, paddingHorizontal: 18,
              backgroundColor: chrome.banner, gap: 4,
              shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 6 },
  maneuverDist: { color: chrome.bannerText, fontSize: 28, fontWeight: '800' },
  maneuverStreet: { color: chrome.street, fontSize: 17, fontWeight: '700' },
  rerouting: { color: chrome.street, fontSize: 13, fontWeight: '600' },
  after: { color: '#B9C0CC', fontSize: 13 },
  info: { position: 'absolute', left: 14, right: 14, padding: 12, borderRadius: 16, borderWidth: 1 },
  infoText: { fontSize: 14 },
  banner: { position: 'absolute', left: 14, right: 14, padding: 12, borderRadius: 16, borderWidth: 1,
            borderColor: colors.warn, backgroundColor: 'rgba(28,18,6,0.95)', gap: 2 },
  bannerTitle: { color: '#FFB070', fontFamily: fonts.display, fontWeight: '800', letterSpacing: -0.3, fontSize: 17 },
  bannerText: { color: colors.warnText, fontSize: 13 },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,176,112,0.45)', marginBottom: 6 },
  streetPill: { maxWidth: '100%', backgroundColor: chrome.banner, borderRadius: 16,
                paddingHorizontal: 14, paddingVertical: 6 },
  streetText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  speedo: { position: 'absolute', left: 14 },
  reportBtn: { position: 'absolute', right: 14, width: 64, height: 64, borderRadius: 32, backgroundColor: chrome.report,
               alignItems: 'center', justifyContent: 'center',
               shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 5 },
  sideBtn: { position: 'absolute', right: 18, width: 52, height: 52, borderRadius: 26 },
  backBtn: { position: 'absolute', right: 14, height: 46, paddingHorizontal: 16, borderRadius: 23, flexDirection: 'row',
             alignItems: 'center', gap: 8, backgroundColor: chrome.locate,
             shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  backText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  navPanel: { position: 'absolute', left: 0, right: 0, bottom: 0, height: BOTTOM_NAV, paddingHorizontal: 14, paddingBottom: 10,
              flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopLeftRadius: 18, borderTopRightRadius: 18,
              shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: -2 }, elevation: 8 },
  panelBtn: { width: 46, height: 46, borderRadius: 23 },
  etaBig: { fontSize: 26, fontWeight: '800' },
  etaSmall: { fontSize: 13, fontWeight: '600' },
  searchBar: { position: 'absolute', left: 14, right: 14, bottom: 14, height: BOTTOM_IDLE - 20, flexDirection: 'row', alignItems: 'center', gap: 12,
               paddingHorizontal: 18, borderRadius: 26, borderWidth: 1,
               shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 5 },
  searchText: { fontSize: 17, fontWeight: '600' },
  sosBar: { position: 'absolute', left: 12, right: 84, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: colors.danger,
            zIndex: 42, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 6 },
  sosBarTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  sosBarText: { color: 'rgba(255,255,255,0.9)', fontSize: 13 },
  placePin: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.neon, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  sosPin: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.danger, borderWidth: 2, borderColor: '#FFFFFF' },
  sosPinText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12 },
  trip: { position: 'absolute', left: 12, right: 12, padding: 14, gap: 2, borderRadius: 18, borderWidth: 1, zIndex: 45, maxWidth: 520, alignSelf: 'center',
          shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  tripHead: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1, marginBottom: 4 },
  tripStop: { fontSize: 15, fontWeight: '700', paddingVertical: 2 },
  tripBtn: { flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tripBtnText: { fontSize: 14, fontWeight: '800' },
  tripNote: { fontSize: 12, lineHeight: 17, marginTop: 8 },
  gpsPill: { position: 'absolute', right: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, zIndex: 30 },
  gpsText: { fontSize: 13, fontWeight: '700' },
  offer: { position: 'absolute', left: 12, right: 12, padding: 14, gap: 2, borderRadius: 16, borderWidth: 2, zIndex: 40,
           maxWidth: 520, alignSelf: 'center' },
  offerTitle: { fontSize: 15, fontWeight: '800' },
  offerText: { fontSize: 14 },
  offerBtn: { flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  offerBtnText: { fontSize: 15, fontWeight: '800' },
  carLabel: { fontFamily: fonts.mono, fontSize: 10, color: colors.holo, backgroundColor: 'rgba(6,12,22,0.88)',
              borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 5, paddingVertical: 1 },
  carLabelCrew: { color: colors.neon, borderColor: colors.neon },
});

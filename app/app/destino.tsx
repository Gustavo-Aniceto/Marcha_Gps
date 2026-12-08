// "Para onde?": busca o lugar (Photon/OpenStreetMap) e começa a navegação.
// Roteiro: o "+" de cada resultado põe uma parada (até 10). Parado, monta a lista e toca em "Ir";
// navegando, a parada entra no fim do roteiro que já está rodando.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { searchPlaces, RoutingError, type Place } from '../src/lib/routing';
import { useNavigation } from '../src/lib/navigation';
import { lastKnownPosition } from '../src/lib/lastPosition';
import { routeErrorText } from '../src/lib/nav.ts';
import { addStop, MAX_STOPS, moveStop, removeStop } from '../src/lib/trip.ts';
import { colors, corner, fonts, touch } from '../src/theme/tokens.ts';
import { goBack } from '../src/lib/goBack';
import { useSavedPlaces } from '../src/lib/useSavedPlaces';
import { Icon } from '../src/components/Icon';
import { matchLocal, mergeSuggestions, type Suggestion } from '../src/lib/suggest.ts';
import { parsePlaceText } from '../src/lib/placeParse.ts';
import { distanceText, filterSaved, findNearby, kindLabel, metersBetween, SAVED_KINDS, toPlace, type SavedKind, type SavedPlace } from '../src/lib/savedPlaces.ts';

export default function Destino() {
  const router = useRouter();
  const nav = useNavigation();
  const navigating = nav.status !== 'idle';
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Place[]>([]); // roteiro montado antes de sair
  const seq = useRef(0);
  const saved = useSavedPlaces();
  const [kindFilter, setKindFilter] = useState<SavedKind | 'todos'>('todos');
  const [picking, setPicking] = useState<string | null>(null); // resultado esperando escolher o tipo pra salvar
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [defining, setDefining] = useState<'casa' | 'trabalho' | null>(null); // próximo resultado tocado vira casa/trabalho

  // busca enquanto digita (espera parar de digitar um pouco)
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3 || parsePlaceText(text)) { setResults([]); setError(null); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await searchPlaces(text, lastKnownPosition());
        if (my === seq.current) { setResults(found); setError(found.length ? null : 'Nada encontrado. Tente o CEP, o nome da rua com a cidade, ou cole as coordenadas / o link do mapa.'); }
      } catch (e) {
        if (my === seq.current) setError(e instanceof RoutingError && e.message === 'sem_internet'
          ? 'Sem internet.' : routeErrorText(e instanceof RoutingError ? e.message : ''));
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [q]);

  const list = navigating ? nav.stops : draft;
  const full = list.length >= MAX_STOPS;
  const building = navigating || draft.length > 0; // tocar num resultado vira "pôr parada"

  const goNow = (p: Place) => { nav.start(p, lastKnownPosition()); goBack(router); };
  const add = (p: Place) => {
    if (navigating) nav.addStop(p);
    else setDraft((d) => addStop(d, p) as Place[]);
    setQ(''); setResults([]);
  };
  const remove = (i: number) => (navigating ? nav.removeStop(i) : setDraft((d) => removeStop(d, i) as Place[]));
  const move = (i: number, dir: -1 | 1) => (navigating ? nav.moveStop(i, dir) : setDraft((d) => moveStop(d, i, dir) as Place[]));
  const startDraft = () => { nav.startTrip(draft, lastKnownPosition()); goBack(router); };

  const idle = q.trim().length < 2;
  const here = lastKnownPosition();
  const favs = filterSaved(saved.items, kindFilter).filter((x) => kindFilter !== 'todos' || (x.kind !== 'casa' && x.kind !== 'trabalho'));
  const quick = (['casa', 'trabalho'] as const).map((k) => ({ k, sp: saved.items.find((x) => x.kind === k) ?? null }));
  const goSaved = (sp: SavedPlace) => { const p = toPlace(sp); if (building) { if (!list.some((x) => x.id === p.id) && !full) add(p); } else goNow(p); };
  async function setAs(p: Place) {
    const kind = defining; if (!kind) return;
    setDefining(null); setQ(''); setResults([]);
    await saveAs(p, kind);
  }
  async function saveAs(p: Place, kind: SavedKind) {
    setPicking(null);
    const err = await saved.save({ name: p.name, detail: p.detail, lat: p.lat, lon: p.lon }, kind);
    setSaveMsg(err ?? `Salvo em ${kindLabel(kind)}.`);
  }

  const showRecents = idle && nav.recents.length > 0;
  // enquanto digita: favoritos e recentes na hora (sem internet), depois o que a busca achar
  const local = React.useMemo(() => matchLocal(q, saved.items, nav.recents), [q, saved.items, nav.recents]);
  // coordenadas ou link de mapa colados viram o ponto na hora, sem internet
  const typed = React.useMemo(() => parsePlaceText(q), [q]);
  const rows: Suggestion[] = showRecents ? nav.recents : idle ? [] : typed ? [{ ...typed, tag: 'Coordenadas' }] : mergeSuggestions(local, results);

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <TextInput
          style={s.input}
          value={q}
          onChangeText={setQ}
          placeholder={defining ? (defining === 'casa' ? 'Endereço da sua casa' : 'Endereço do seu trabalho') : building ? 'Adicionar parada: endereço, posto…' : 'Para onde? Endereço, lugar, posto…'}
          placeholderTextColor={colors.textMuted}
          autoFocus
          returnKeyType="search"
          accessibilityLabel={building ? 'Buscar parada' : 'Buscar destino'}
        />
        <Pressable onPress={() => goBack(router)} style={s.cancel} accessibilityRole="button">
          <Text style={s.cancelText}>{navigating ? 'Pronto' : 'Cancelar'}</Text>
        </Pressable>
      </View>

      {list.length > 0 && (
        <View style={s.trip}>
          <Text style={s.section}>{navigating ? 'ROTEIRO (A PRIMEIRA É PRA ONDE VOCÊ ESTÁ INDO)' : 'ROTEIRO'}</Text>
          {list.map((p, i) => (
            <View key={p.id} style={s.stopRow}>
              <View style={[s.stopNum, i === 0 && navigating && { backgroundColor: colors.route, borderColor: colors.route }]}>
                <Text style={s.stopNumText}>{i + 1}</Text>
              </View>
              <Text style={s.stopName} numberOfLines={1}>{p.name}</Text>
              {i > (navigating ? 1 : 0) && (
                <IconBtn label={`Subir ${p.name}`} d="M6 15l6-6 6 6" onPress={() => move(i, -1)} />
              )}
              {i < list.length - 1 && (!navigating || i > 0) && (
                <IconBtn label={`Descer ${p.name}`} d="M6 9l6 6 6-6" onPress={() => move(i, 1)} />
              )}
              <IconBtn label={navigating && i === 0 ? `Pular ${p.name}` : `Tirar ${p.name}`} d="M6 6l12 12M18 6 6 18" onPress={() => remove(i)} />
            </View>
          ))}
          {!navigating && (
            <Pressable onPress={startDraft} style={({ pressed }) => [s.goBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={s.goText}>{draft.length > 1 ? `Ir · ${draft.length} paradas` : 'Ir'}</Text>
            </Pressable>
          )}
          {full && <Text style={s.hint}>Máximo de {MAX_STOPS} paradas.</Text>}
        </View>
      )}

      {loading && <ActivityIndicator color={colors.neon} style={{ marginTop: 16 }} />}
      {!!error && !loading && rows.length === 0 && <Text style={s.error}>{error}</Text>}

      <FlatList
        data={rows}
        ListHeaderComponent={idle ? (
          <View>
            <View style={s.quickRow}>
              {quick.map(({ k, sp }) => (
                <View key={k} style={s.quick}>
                  <Pressable onPress={() => (sp ? goSaved(sp) : setDefining(k))} style={({ pressed }) => [s.quickMain, pressed && { opacity: 0.7 }]}
                             accessibilityRole="button" accessibilityLabel={sp ? `${building ? 'Pôr parada' : 'Ir para'} ${k === 'casa' ? 'casa' : 'trabalho'}` : `Definir ${k === 'casa' ? 'casa' : 'trabalho'}`}>
                    <Icon name={k === 'casa' ? 'home' : 'work'} size={20} color={sp ? colors.neon : colors.textDim} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.quickTitle}>{k === 'casa' ? 'Casa' : 'Trabalho'}</Text>
                      <Text style={s.quickSub} numberOfLines={1}>{sp ? (here ? distanceText(metersBetween(here, sp)) : sp.name) : 'Definir'}</Text>
                    </View>
                  </Pressable>
                  {sp && (
                    <Pressable onPress={() => setDefining(k)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Trocar ${k === 'casa' ? 'casa' : 'trabalho'}`}>
                      <Text style={s.quickEdit}>Trocar</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
            {!!defining && (
              <Text style={s.hint}>Busque o endereço {defining === 'casa' ? 'da sua casa' : 'do seu trabalho'} e toque no resultado. Só você vê, e aparece no seu mapa com um ícone.</Text>
            )}
            <View style={s.favHead}>
              <Text style={[s.section, { marginTop: 0, paddingHorizontal: 0, flex: 1 }]}>FAVORITOS E CHECKPOINTS</Text>
              <Pressable onPress={() => router.push('/favoritos' as never)} accessibilityRole="link" hitSlop={8}>
                <Text style={s.manage}>Gerenciar ›</Text>
              </Pressable>
            </View>
            {saved.items.length > 0 && (
              <View style={s.chips}>
                {([{ value: 'todos', short: 'Todos' }, ...SAVED_KINDS] as { value: SavedKind | 'todos'; short: string }[]).map((k) => (
                  <Pressable key={k.value} onPress={() => setKindFilter(k.value)} accessibilityRole="button" accessibilityState={{ selected: kindFilter === k.value }}
                             style={[s.chip, kindFilter === k.value && s.chipOn]}>
                    <Text style={[s.chipText, kindFilter === k.value && { color: colors.ink }]}>{k.short}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {saved.loaded && saved.items.length === 0 && (
              <Text style={s.hint}>Toque na estrela ☆ de qualquer resultado pra guardar o lugar como rolê, destino favorito ou favorito. Depois é só tocar nele aqui pra sair direto com a rota.</Text>
            )}
            {favs.map((sp) => {
              const inTrip = list.some((x) => x.id === `saved:${sp.id}`);
              return (
                <Pressable key={sp.id} onPress={() => goSaved(sp)} style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
                           accessibilityRole="button" accessibilityLabel={`${building ? 'Pôr parada' : 'Ir para'} ${sp.name}, ${kindLabel(sp.kind)}`}>
                  <View style={[s.kindDot, { backgroundColor: sp.kind === 'role' ? colors.neon : sp.kind === 'destino' ? colors.route : colors.lineStrong }]} />
                  <View style={{ flex: 1, paddingVertical: 10 }}>
                    <Text style={s.name} numberOfLines={1}>{sp.name}</Text>
                    <Text style={s.detail} numberOfLines={1}>
                      {kindLabel(sp.kind)}{here ? ` · ${distanceText(metersBetween(here, sp))}` : ''}
                    </Text>
                  </View>
                  <Text style={s.plusText}>{inTrip ? '✓' : building ? '+ Parada' : 'Ir ›'}</Text>
                </Pressable>
              );
            })}
            {!!saveMsg && <Text style={s.hint}>{saveMsg}</Text>}
            {showRecents && <Text style={s.section}>RECENTES</Text>}
          </View>
        ) : null}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const inTrip = list.some((x) => x.id === item.id);
          const savedHere = findNearby(saved.items, item);
          return (
            <View>
              <View style={s.row}>
                <Pressable onPress={() => (defining ? setAs(item) : building ? (!inTrip && !full && add(item)) : goNow(item))} style={({ pressed }) => [{ flex: 1, paddingVertical: 12 }, pressed && { opacity: 0.7 }]}
                           accessibilityRole="button" accessibilityLabel={building ? `Pôr parada: ${item.name}` : `Ir para ${item.name}`}>
                  <Text style={s.name} numberOfLines={1}>{item.name}</Text>
                  {(!!item.detail || !!item.tag) && (
                    <Text style={s.detail} numberOfLines={1}>{item.tag ? `${item.tag}${item.detail ? ' · ' : ''}` : ''}{item.detail}</Text>
                  )}
                </Pressable>
                <Pressable onPress={() => (savedHere ? setSaveMsg(`Já está salvo como ${kindLabel(savedHere.kind)}.`) : setPicking(picking === item.id ? null : item.id))}
                           hitSlop={6} style={s.star} accessibilityRole="button"
                           accessibilityLabel={savedHere ? `${item.name} já está nos favoritos` : `Salvar ${item.name} nos favoritos`}>
                  <Text style={{ color: savedHere ? colors.neon : colors.textDim, fontSize: 20 }}>{savedHere ? '★' : '☆'}</Text>
                </Pressable>
                <Pressable onPress={() => add(item)} disabled={inTrip || full} hitSlop={6}
                           style={[s.plus, (inTrip || full) && { opacity: 0.4 }]} accessibilityRole="button"
                           accessibilityLabel={inTrip ? `${item.name} já está no roteiro` : `Pôr ${item.name} como parada`}>
                  <Text style={s.plusText}>{inTrip ? '✓' : '+ Parada'}</Text>
                </Pressable>
              </View>
              {picking === item.id && (
                <View style={s.pick}>
                  {SAVED_KINDS.map((k) => (
                    <Pressable key={k.value} onPress={() => saveAs(item, k.value)} style={s.pickBtn} accessibilityRole="button" accessibilityLabel={`Salvar como ${k.label}`}>
                      <Text style={s.pickText}>{k.short}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        }}
      />
      <Text style={s.credit}>Busca e rotas: © colaboradores do OpenStreetMap</Text>
    </View>
  );
}

function IconBtn({ label, d, onPress }: { label: string; d: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={s.iconBtn} accessibilityRole="button" accessibilityLabel={label}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={colors.textDim} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <Path d={d} />
      </Svg>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingTop: 54 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, marginBottom: 8 },
  input: { flex: 1, minHeight: touch, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: corner.field, backgroundColor: colors.panel,
           color: colors.text, paddingHorizontal: 12, fontSize: 16 },
  cancel: { minHeight: touch, justifyContent: 'center' },
  cancelText: { color: colors.holo, fontSize: 15 },
  section: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1, paddingHorizontal: 16, marginTop: 8, marginBottom: 4 },
  trip: { borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 10, gap: 2 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 44 },
  stopNum: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panelAlt,
             alignItems: 'center', justifyContent: 'center' },
  stopNumText: { color: colors.text, fontSize: 12, fontWeight: '800' },
  stopName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panel },
  goBtn: { marginHorizontal: 16, marginTop: 8, minHeight: 48, borderRadius: corner.field, backgroundColor: colors.neon,
           alignItems: 'center', justifyContent: 'center' },
  goText: { color: colors.ink, fontWeight: '800', fontSize: 15 },
  hint: { color: colors.textMuted, fontSize: 12, paddingHorizontal: 16, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.line, minHeight: touch },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  plus: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong,
          alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panelAlt },
  plusText: { color: colors.neon, fontSize: 13, fontWeight: '800' },
  favHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginTop: 8, marginBottom: 4 },
  manage: { color: colors.holo, fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 6, flexWrap: 'wrap' },
  chip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.neon, borderColor: colors.neon },
  chipText: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  quickRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: 6, marginBottom: 6 },
  quick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: corner.card, backgroundColor: colors.panel, paddingHorizontal: 12 },
  quickMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  quickTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  quickSub: { color: colors.textMuted, fontSize: 12 },
  quickEdit: { color: colors.holo, fontSize: 12, fontWeight: '700' },
  kindDot: { width: 10, height: 10, borderRadius: 5 },
  star: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pick: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  pickBtn: { flex: 1, minHeight: 40, borderRadius: 20, backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.neon, alignItems: 'center', justifyContent: 'center' },
  pickText: { color: colors.neon, fontSize: 13, fontWeight: '800' },
  error: { color: colors.textDim, paddingHorizontal: 16, marginTop: 16 },
  credit: { color: colors.textMuted, fontSize: 11, textAlign: 'center', padding: 12 },
});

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

  // busca enquanto digita (espera parar de digitar um pouco)
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) { setResults([]); setError(null); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await searchPlaces(text, lastKnownPosition());
        if (my === seq.current) { setResults(found); setError(found.length ? null : 'Nada encontrado. Tente com o bairro ou a cidade.'); }
      } catch (e) {
        if (my === seq.current) setError(e instanceof RoutingError && e.message === 'sem_internet'
          ? 'Sem internet.' : routeErrorText(e instanceof RoutingError ? e.message : ''));
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 450);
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

  const showRecents = q.trim().length < 3 && nav.recents.length > 0;
  const rows = showRecents ? nav.recents : results;

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <TextInput
          style={s.input}
          value={q}
          onChangeText={setQ}
          placeholder={building ? 'Adicionar parada: endereço, posto…' : 'Para onde? Endereço, lugar, posto…'}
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

      {showRecents && <Text style={s.section}>RECENTES</Text>}
      {loading && <ActivityIndicator color={colors.neon} style={{ marginTop: 16 }} />}
      {!!error && !loading && <Text style={s.error}>{error}</Text>}

      <FlatList
        data={rows}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const inTrip = list.some((x) => x.id === item.id);
          return (
            <View style={s.row}>
              <Pressable onPress={() => (building ? (!inTrip && !full && add(item)) : goNow(item))} style={({ pressed }) => [{ flex: 1, paddingVertical: 12 }, pressed && { opacity: 0.7 }]}
                         accessibilityRole="button" accessibilityLabel={building ? `Pôr parada: ${item.name}` : `Ir para ${item.name}`}>
                <Text style={s.name} numberOfLines={1}>{item.name}</Text>
                {!!item.detail && <Text style={s.detail} numberOfLines={1}>{item.detail}</Text>}
              </Pressable>
              <Pressable onPress={() => add(item)} disabled={inTrip || full} hitSlop={6}
                         style={[s.plus, (inTrip || full) && { opacity: 0.4 }]} accessibilityRole="button"
                         accessibilityLabel={inTrip ? `${item.name} já está no roteiro` : `Pôr ${item.name} como parada`}>
                <Text style={s.plusText}>{inTrip ? '✓' : '+ Parada'}</Text>
              </Pressable>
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
  error: { color: colors.textDim, paddingHorizontal: 16, marginTop: 16 },
  credit: { color: colors.textMuted, fontSize: 11, textAlign: 'center', padding: 12 },
});

// Favoritos e checkpoints: lugares que a pessoa marca. Tipos: checkpoint de rolê, destino favorito, favorito.
// Tocar num lugar sai direto com a rota. Só ela vê (tabela saved_places, RLS do dono).
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Body, Button, Card, ErrorText, Field, Label, Mono, Pills, Screen, Title } from '../src/components/ui';
import { useNavigation } from '../src/lib/navigation';
import { lastKnownPosition } from '../src/lib/lastPosition';
import { useSavedPlaces } from '../src/lib/useSavedPlaces';
import { distanceText, filterSaved, findNearby, kindLabel, MAX_SAVED, metersBetween, SAVED_KINDS, toPlace, type SavedKind, type SavedPlace } from '../src/lib/savedPlaces.ts';
import { colors } from '../src/theme/tokens.ts';
import { goBack } from '../src/lib/goBack';

const KIND_COLOR: Record<SavedKind, string> = { role: colors.neon, destino: colors.route, favorito: colors.textDim };

export default function Favoritos() {
  const router = useRouter();
  const nav = useNavigation();
  const saved = useSavedPlaces();
  const [filter, setFilter] = useState<SavedKind | 'todos'>('todos');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<SavedKind>('role');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const here = lastKnownPosition();
  const list = filterSaved(saved.items, filter);

  async function saveHere() {
    setError(null); setMsg(null); setBusy(true);
    try {
      let pos = lastKnownPosition();
      if (!pos) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted') { setError('Preciso da sua localização pra marcar o lugar onde você está.'); return; }
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        pos = { lat: loc.coords.latitude, lon: loc.coords.longitude } as never;
      }
      const p = pos as { lat: number; lon: number };
      const near = findNearby(saved.items, p);
      if (near) { setError(`Você já salvou esse lugar como "${near.name}".`); return; }
      const err = await saved.save({ name: name.trim() || 'Meu lugar', detail: 'Marcado onde eu estava', lat: p.lat, lon: p.lon }, kind);
      if (err) setError(err); else { setMsg(`Salvo em ${kindLabel(kind)}.`); setName(''); }
    } catch {
      setError('Não consegui pegar sua localização agora. Tenta de novo com o GPS ligado.');
    } finally { setBusy(false); }
  }

  const go = (sp: SavedPlace) => { nav.start(toPlace(sp), lastKnownPosition()); goBack(router, '/'); };

  async function rename(sp: SavedPlace) {
    const err = await saved.update(sp.id, { name: draft });
    if (err) setError(err); else { setEditing(null); setError(null); }
  }

  return (
    <Screen>
      <Title back="/" sub="Marque os lugares do rolê. Tocou, a rota já sai.">Favoritos</Title>
      <ErrorText>{error}</ErrorText>

      <Card>
        <Label>Marcar onde estou agora</Label>
        <Field label="Nome do lugar" value={name} onChangeText={setName} placeholder="Ex.: Posto da Faria Lima, Pico do rolê" maxLength={60} />
        <Pills options={SAVED_KINDS.map((k) => ({ value: k.value, label: k.short }))} value={kind} onChange={setKind} />
        <Body dim>{SAVED_KINDS.find((k) => k.value === kind)?.hint}. Pra salvar outro lugar, procure em "Para onde?" e toque na estrela ☆.</Body>
        <Button title="Salvar este lugar" loading={busy} onPress={saveHere} />
        {msg && <Text style={{ color: colors.neon, fontSize: 14 }} accessibilityLiveRegion="polite">{msg}</Text>}
      </Card>

      <Pills options={[{ value: 'todos' as const, label: 'Todos' }, ...SAVED_KINDS.map((k) => ({ value: k.value, label: k.short }))]}
             value={filter} onChange={setFilter} />

      {saved.loaded && list.length === 0 && (
        <Body dim>{saved.items.length === 0 ? 'Nenhum lugar salvo ainda.' : 'Nada nesse tipo.'}</Body>
      )}

      {list.map((sp) => (
        <Card key={sp.id}>
          <Pressable onPress={() => go(sp)} accessibilityRole="button" accessibilityLabel={`Ir para ${sp.name}`}
                     style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: KIND_COLOR[sp.kind] }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>{sp.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }} numberOfLines={1}>
                {kindLabel(sp.kind)}{here ? ` · ${distanceText(metersBetween(here, sp))}` : ''}{sp.detail ? ` · ${sp.detail}` : ''}
              </Text>
            </View>
            <Mono color={colors.neon}>IR ›</Mono>
          </Pressable>

          {editing === sp.id ? (
            <>
              <Field label="Novo nome" value={draft} onChangeText={setDraft} maxLength={60} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button title="Salvar nome" onPress={() => rename(sp)} /></View>
                <View style={{ flex: 1 }}><Button title="Cancelar" variant="secondary" onPress={() => setEditing(null)} /></View>
              </View>
            </>
          ) : (
            <>
              <Pills options={SAVED_KINDS.map((k) => ({ value: k.value, label: k.short }))} value={sp.kind}
                     onChange={async (k) => { const err = await saved.update(sp.id, { kind: k }); setError(err); }} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button title="Renomear" variant="secondary" onPress={() => { setEditing(sp.id); setDraft(sp.name); }} />
                </View>
                <View style={{ flex: 1 }}>
                  {confirmDel === sp.id
                    ? <Button title="Confirmar: apagar" variant="secondary" color={colors.danger}
                              onPress={async () => { const err = await saved.remove(sp.id); setError(err); setConfirmDel(null); }} />
                    : <Button title="Apagar" variant="secondary" color={colors.danger} onPress={() => setConfirmDel(sp.id)} />}
                </View>
              </View>
            </>
          )}
        </Card>
      ))}
      <Body dim>{saved.items.length} de {MAX_SAVED} lugares. Só você vê esses lugares: eles não aparecem pra equipe nem no mapa.</Body>
    </Screen>
  );
}

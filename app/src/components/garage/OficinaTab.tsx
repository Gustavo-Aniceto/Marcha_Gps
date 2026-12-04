// Aba "Oficina" da garagem: monta o tabuleiro (elevador, ferramentas, pneus...) e deixa o carro dentro.
// Toque no carro (fora do modo editar) abre a ficha dele.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Body, Button, Card, ErrorText } from '../ui';
import { Icon } from '../Icon';
import { GarageBoard, type BoardCar } from '../GarageBoard';
import { db } from '../../lib/db';
import { friendlyError } from '../../lib/errors.ts';
import { colors, fonts } from '../../theme/tokens.ts';
import {
  FLOORS, KINDS, MAX_ITEMS, PLACE_TEXT, firstFree, itemAt, kindLabel, movedBy, newItemId, placeError, rotated, starterItems, toPayload,
  type Floor, type GarageItem,
} from '../../lib/garageBoard.ts';

export interface GarageCar extends BoardCar { id: string; make: string; model: string; is_active?: boolean }

interface Saved { floor: Floor; items: { id: string; kind: GarageItem['kind']; x: number; y: number; rot: 0 | 1; car_id: string | null }[] }

const Chip = ({ label, on, onPress, hint }: { label: string; on?: boolean; onPress: () => void; hint?: string }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hint ? `${label}. ${hint}` : label}
             style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, justifyContent: 'center',
                                        borderColor: on ? 'rgba(201,238,98,0.55)' : colors.line,
                                        backgroundColor: on ? 'rgba(201,238,98,0.12)' : colors.panelAlt, opacity: pressed ? 0.8 : 1 })}>
    <Text style={{ color: on ? colors.neon : colors.textDim, fontSize: 13, fontWeight: '600' }}>{label}</Text>
  </Pressable>
);

export function OficinaTab({ cars, onOpenCar }: { cars: GarageCar[]; onOpenCar: (id: string) => void }) {
  const router = useRouter();
  const [floor, setFloor] = useState<Floor>('grafite');
  const [items, setItems] = useState<GarageItem[]>([]);
  const [saved, setSaved] = useState<string>('');
  const [loaded, setLoaded] = useState(false);
  const [edit, setEdit] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const snapshot = (fl: Floor, its: GarageItem[]) => JSON.stringify({ fl, it: its.map((i) => [i.kind, i.x, i.y, i.rot, i.car_id ?? null]).sort() });

  const load = useCallback(async () => {
    const { data, error: e } = await db.rpc('my_garage');
    if (e) { setError(friendlyError(e)); setLoaded(true); return; }
    const g = data as Saved | null;
    const its: GarageItem[] = (g?.items ?? []).map((i) => ({ id: i.id, kind: i.kind, x: i.x, y: i.y, rot: i.rot, car_id: i.car_id }));
    setFloor(g?.floor ?? 'grafite'); setItems(its); setSaved(snapshot(g?.floor ?? 'grafite', its)); setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  // Garagem vazia e a pessoa tem carro: deixa o carro na oficina (uma vez só; se ela esvaziar depois, respeitamos).
  const starter = useRef(false);
  useEffect(() => {
    if (!loaded || starter.current || items.length > 0 || cars.length === 0) return;
    starter.current = true;
    (async () => {
      try { if (await AsyncStorage.getItem('marcha.garagem.inicial')) return; } catch { /* sem armazenamento: segue */ }
      // o carro ativo vai primeiro (fica no elevador); os outros ficam ao lado, todos cabem na oficina
      const ordered = [...cars].sort((a, b) => Number(!!b.is_active) - Number(!!a.is_active));
      const { error: e } = await db.rpc('save_garage', { p_floor: 'grafite', p_items: toPayload(starterItems(ordered.map((c) => c.id))) });
      if (e) return;
      try { await AsyncStorage.setItem('marcha.garagem.inicial', '1'); } catch { /* ok */ }
      await load();
      setMsg((cars.length > 1 ? 'Deixei os seus carros na oficina.' : 'Deixei o seu carro na oficina.')+' Toque em Editar garagem pra mudar do seu jeito.');
    })();
  }, [loaded, items.length, cars, load]);

  const carMap = useMemo(() => Object.fromEntries(cars.map((c) => [c.id, c])) as Record<string, GarageCar>, [cars]);
  const placedCarIds = new Set(items.filter((i) => i.car_id).map((i) => i.car_id as string));
  // carro que foi apagado some do tabuleiro (o banco já tira; aqui só não desenha sem dados)
  const visible = items.filter((i) => i.kind !== 'car' || (i.car_id && carMap[i.car_id]));
  const dirty = loaded && snapshot(floor, items) !== saved;
  const selected = visible.find((i) => i.id === selectedId) ?? null;
  const freeCars = cars.filter((c) => !placedCarIds.has(c.id));

  function add(kind: GarageItem['kind'], car_id: string | null = null) {
    setMsg(null); setError(null);
    const pos = firstFree(items, kind);
    if (!pos) { setError(items.length >= MAX_ITEMS ? PLACE_TEXT.cheio : 'Não achei lugar livre no tabuleiro. Tira uma peça.'); return; }
    const it: GarageItem = { id: newItemId(), kind, car_id, ...pos };
    setItems((l) => [...l, it]); setSelectedId(it.id);
    setMsg(kind === 'car' ? 'Carro na garagem. Toque numa casa vazia pra mover.' : `${kindLabel(kind)} colocado. Toque numa casa vazia pra mover.`);
  }

  function tapCell(x: number, y: number) {
    if (!edit) return;
    setError(null);
    if (!selected) { setMsg('Toque numa peça pra escolher, depois numa casa vazia pra mover.'); return; }
    const next = { ...selected, x, y };
    const err = placeError(items, next);
    if (err) { setError(PLACE_TEXT[err]); return; }
    setItems((l) => l.map((i) => (i.id === selected.id ? next : i))); setMsg(null);
  }

  function tapItem(it: GarageItem) {
    setError(null);
    if (!edit) {
      if (it.kind === 'car' && it.car_id) onOpenCar(it.car_id);
      else setMsg(kindLabel(it.kind));
      return;
    }
    setSelectedId((cur) => (cur === it.id ? null : it.id));
    setMsg(null);
  }

  function tapBoard(x: number, y: number) {
    // toque na casa de baixo de uma peça (ex.: o elevador debaixo do carro) também seleciona
    const hit = itemAt(visible, x, y);
    if (hit && hit.id !== selectedId) { tapItem(hit); return; }
    tapCell(x, y);
  }

  function step(dx: number, dy: number) {
    if (!selected) return;
    const r = movedBy(items, selected, dx, dy);
    if ('error' in r) { setError(PLACE_TEXT[r.error]); return; }
    setItems((l) => l.map((i) => (i.id === selected.id ? r.item : i))); setError(null); setMsg(null);
  }
  function moveMyCar() {
    const car = visible.find((i) => i.kind === 'car');
    if (!car) return;
    setEdit(true); setSelectedId(car.id); setError(null);
    setMsg('Use as setas ou toque numa casa vazia pra levar o carro. Depois é só salvar.');
  }

  function rotate() {
    if (!selected) return;
    const r = rotated(items, selected);
    if (!r) { setError('Não dá pra girar aqui: bate em outra peça ou na borda.'); return; }
    setItems((l) => l.map((i) => (i.id === selected.id ? r : i))); setError(null);
  }
  function remove() {
    if (!selected) return;
    setItems((l) => l.filter((i) => i.id !== selected.id)); setSelectedId(null); setMsg(null);
  }

  async function save() {
    setBusy(true); setError(null); setMsg(null);
    const { error: e } = await db.rpc('save_garage', { p_floor: floor, p_items: toPayload(visible) });
    setBusy(false);
    if (e) { setError(friendlyError(e)); return; }
    await load();
    setEdit(false); setSelectedId(null); setMsg('Garagem salva.');
  }
  function cancel() { load(); setEdit(false); setSelectedId(null); setMsg(null); setError(null); }

  if (!loaded) return <Body dim>Abrindo a garagem…</Body>;
  const empty = visible.length === 0;

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ padding: 10, gap: 8 }}>
        <GarageBoard items={visible} floor={floor} cars={carMap} editable={edit} worker selectedId={selected?.id}
                     onTapCell={tapBoard} onTapItem={tapItem}
                     label={`Sua garagem em 3D com ${visible.length} peças`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontFamily: fonts.mono }}>{visible.length}/{MAX_ITEMS} PEÇAS</Text>
          {!edit && !empty && <Text style={{ color: colors.textMuted, fontSize: 12 }}>Toque no carro pra abrir a ficha</Text>}
        </View>
      </Card>

      {!edit && empty && (
        <Card accent={colors.neon} style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Sua garagem está vazia</Text>
          <Body dim>Monte a oficina do seu jeito: elevador, bancada de ferramentas, pneus, geladeira, letreiro neon. E deixe o seu carro lá dentro.</Body>
          {cars.length > 0
            ? <Button title="Colocar meu carro na garagem" onPress={() => { setEdit(true); add('car', (cars.find((c) => c.is_active) ?? cars[0]).id); }} />
            : <Body dim>Primeiro monte o seu carro na aba Carro, depois ele aparece aqui.</Body>}
        </Card>
      )}

      {!edit && !empty && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {visible.some((i) => i.kind === 'car') && (
            <View style={{ flex: 1 }}><Button title="Mexer no carro" onPress={moveMyCar} /></View>
          )}
          <View style={{ flex: 1 }}><Button title="Editar garagem" variant="secondary" onPress={() => { setEdit(true); setMsg(null); }} /></View>
        </View>
      )}
      {msg && !edit && <Text style={{ color: colors.neon, fontWeight: '700' }} accessibilityLiveRegion="polite">{msg}</Text>}

      {edit && (
        <Card style={{ gap: 12 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Editar garagem</Text>

          {selected ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.neon, fontWeight: '700' }}>
                {selected.kind === 'car' && selected.car_id ? `${carMap[selected.car_id]?.make ?? ''} ${carMap[selected.car_id]?.model ?? ''}`.trim() : kindLabel(selected.kind)} escolhido
              </Text>
              <Body dim>Use as setas pra andar uma casa, ou toque numa casa vazia pra levar direto.</Body>
              <View style={{ alignSelf: 'center', gap: 8 }}>
                {([[['↖', 'esquerda-cima', -1, 0], ['↗', 'direita-cima', 0, -1]], [['↙', 'esquerda-baixo', 0, 1], ['↘', 'direita-baixo', 1, 0]]] as const).map((row, ri) => (
                  <View key={ri} style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
                    {row.map(([ch, name, dx, dy]) => (
                      <Pressable key={name} onPress={() => step(dx, dy)} accessibilityRole="button" accessibilityLabel={`Andar para ${name}`}
                                 style={({ pressed }) => ({ width: 64, height: 48, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(201,238,98,0.55)',
                                                            backgroundColor: 'rgba(201,238,98,0.12)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                        <Text style={{ color: colors.neon, fontSize: 24, fontWeight: '700' }}>{ch}</Text>
                      </Pressable>
                    ))}
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {(selected.kind === 'car' || selected.kind === 'lift') && (
                  <View style={{ flex: 1 }}><Button title="Girar" variant="secondary" onPress={rotate} /></View>
                )}
                <View style={{ flex: 1 }}><Button title="Tirar" variant="secondary" color={colors.danger} onPress={remove} /></View>
                <View style={{ flex: 1 }}><Button title="Soltar" variant="secondary" onPress={() => setSelectedId(null)} /></View>
              </View>
            </View>
          ) : (
            <Body dim>Toque numa peça do tabuleiro pra mover, girar ou tirar. Ou coloque uma nova abaixo.</Body>
          )}

          {freeCars.length > 0 && (
            <>
              <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>Seus carros</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {freeCars.map((c) => <Chip key={c.id} label={`+ ${c.make} ${c.model}`} onPress={() => add('car', c.id)} />)}
              </View>
            </>
          )}
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>Peças da oficina</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {KINDS.map((k) => <Chip key={k.id} label={`+ ${k.label}`} hint={k.hint} onPress={() => add(k.id)} />)}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>Piso</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {FLOORS.map((f) => (
              <Pressable key={f.id} onPress={() => setFloor(f.id)} accessibilityRole="button" accessibilityState={{ selected: floor === f.id }}
                         accessibilityLabel={`Piso ${f.label}`}
                         style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1,
                                  borderColor: floor === f.id ? 'rgba(201,238,98,0.55)' : colors.line, backgroundColor: floor === f.id ? 'rgba(201,238,98,0.12)' : colors.panelAlt }}>
                <View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: f.a, borderWidth: 1, borderColor: colors.lineStrong }} />
                <Text style={{ color: floor === f.id ? colors.neon : colors.textDim, fontSize: 13, fontWeight: '600' }}>{f.label}</Text>
              </Pressable>
            ))}
          </View>
          <ErrorText>{error}</ErrorText>
          {msg && <Text style={{ color: colors.neon, fontWeight: '700' }} accessibilityLiveRegion="polite">{msg}</Text>}
          <Button title={dirty ? 'Salvar garagem' : 'Salvar'} onPress={save} loading={busy} disabled={!dirty} />
          <Button title={dirty ? 'Cancelar e voltar como estava' : 'Fechar'} variant="secondary" onPress={cancel} />
        </Card>
      )}
      {!edit && <ErrorText>{error}</ErrorText>}
      {!edit && (
        <Pressable onPress={() => router.push('/jogos' as never)} accessibilityRole="button" accessibilityLabel="Abrir os minijogos">
          <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name="flag" size={22} color={colors.neon} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800' }}>Minijogos</Text>
              <Text style={{ color: colors.textDim, fontSize: 13 }}>Arrancada e drift com o pessoal da equipe</Text>
            </View>
            <Icon name="chevron" size={18} color={colors.textMuted} />
          </Card>
        </Pressable>
      )}
      {!edit && !empty && (
        <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Icon name="car" size={22} color={colors.neon} />
          <Text style={{ color: colors.textDim, flex: 1, fontSize: 13, lineHeight: 19 }}>
            Quem entrar no seu perfil vê a sua garagem montada, com o nome das modificações que já estão no carro. Valores e gastos ficam só com você.
          </Text>
        </Card>
      )}
    </View>
  );
}

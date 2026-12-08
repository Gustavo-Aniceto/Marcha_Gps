// Aba "Cuidados": lembretes de manutenção do carro (óleo, filtros, pastilhas, bateria...) por km e/ou por tempo.
// Só do dono. O km atual é o da ficha (`car_sheets.km`); o aviso na aba Conta nasce no banco (`check_my_maintenance`).
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Label, Mono } from '../ui';
import { Section } from '../Section';
import { db } from '../../lib/db';
import { friendlyError } from '../../lib/errors.ts';
import { useSession } from '../../lib/session';
import { colors } from '../../theme/tokens.ts';
import { isoDate, parseBRL } from '../../lib/carProject.ts';
import {
  MAINT_PRESETS, STATE_LABEL, groupMaintenance, maintLabel, nextText, parseKm, type MaintItem, type MaintKind, type MaintState,
} from '../../lib/maintenance.ts';

export interface CareCar { id: string; make: string; model: string; year?: string | number | null }

const STATE_COLOR: Record<MaintState, string> = { vencida: '#FF5C5C', em_breve: '#FFB020', em_dia: colors.neon, sem_registro: colors.textMuted };
const fmtKm = (n: number | null) => (n == null ? '' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));

const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
             style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, justifyContent: 'center',
                                        borderColor: on ? 'rgba(201,238,98,0.55)' : colors.line,
                                        backgroundColor: on ? 'rgba(201,238,98,0.12)' : colors.panelAlt, opacity: pressed ? 0.8 : 1 })}>
    <Text style={{ color: on ? colors.neon : colors.textDim, fontSize: 13, fontWeight: '600' }}>{label}</Text>
  </Pressable>
);

function Pill({ state }: { state: MaintState }) {
  const c = STATE_COLOR[state];
  return (
    <View style={{ borderWidth: 1, borderColor: c, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text style={{ color: c, fontSize: 12, fontWeight: '800' }}>{STATE_LABEL[state]}</Text>
    </View>
  );
}

export function CuidadosTab({ car }: { car: CareCar }) {
  const { profile } = useSession();
  const today = isoDate(new Date());
  const [items, setItems] = useState<MaintItem[]>([]);
  const [km, setKm] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [kmText, setKmText] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [doneKm, setDoneKm] = useState('');
  const [doneCost, setDoneCost] = useState('');
  const [ikm, setIkm] = useState('');
  const [idays, setIdays] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [m, s] = await Promise.all([
      db.from('car_maintenance').select('id, kind, title, interval_km, interval_days, last_km, last_on').eq('car_id', car.id),
      db.from('car_sheets').select('km').eq('car_id', car.id).maybeSingle(),
    ]);
    if (m.error) setError(friendlyError(m.error));
    setItems((m.data ?? []) as MaintItem[]);
    const k = (s.data as { km: number | null } | null)?.km ?? null;
    setKm(k); setKmText(k != null ? fmtKm(k) : '');
    setLoaded(true);
  }, [car.id]);
  useEffect(() => { load(); }, [load]);

  const check = useCallback(async () => { await db.rpc('check_my_maintenance'); }, []);

  async function saveKm() {
    setMsg(null); setError(null);
    const n = parseKm(kmText);
    if (n == null || !profile) { setError('Coloque o km do painel (só números).'); return; }
    const { error: e } = await db.from('car_sheets').upsert({ car_id: car.id, owner_id: profile.id, km: n }, { onConflict: 'car_id' });
    if (e) { setError(friendlyError(e)); return; }
    setMsg(`Km atualizado: ${fmtKm(n)} km.`);
    await load(); await check();
  }

  async function addItem(kind: MaintKind) {
    if (!profile) return;
    setError(null); setMsg(null);
    const p = MAINT_PRESETS.find((x) => x.id === kind);
    const title = kind === 'outro' ? customTitle.trim() : p!.label;
    if (kind === 'outro' && title.length < 2) { setError('Dê um nome pro cuidado (ex.: Troca da correia do alternador).'); return; }
    const { error: e } = await db.from('car_maintenance').insert({
      owner_id: profile.id, car_id: car.id, kind, title,
      interval_km: kind === 'outro' ? 10000 : p!.km, interval_days: kind === 'outro' ? 365 : p!.days,
    });
    if (e) { setError(e.code === '23505' ? 'Esse cuidado já está na lista.' : friendlyError(e)); return; }
    setAdding(false); setCustomTitle('');
    await load();
  }

  async function markDone(it: MaintItem) {
    setError(null); setMsg(null);
    const k = doneKm.trim() ? parseKm(doneKm) : km;
    if (doneKm.trim() && k == null) { setError('Km inválido.'); return; }
    const cents = doneCost.trim() ? parseBRL(doneCost) : null;
    if (doneCost.trim() && (!cents || cents <= 0)) { setError('Valor inválido (ex.: 250 ou 89,90).'); return; }
    const { error: e } = await db.from('car_maintenance').update({ last_km: k, last_on: today, notified: null }).eq('id', it.id);
    if (e) { setError(friendlyError(e)); return; }
    if (k != null && (km == null || k > km) && profile) await db.from('car_sheets').upsert({ car_id: car.id, owner_id: profile.id, km: k }, { onConflict: 'car_id' });
    if (cents && profile) {
      const { error: x } = await db.from('car_expenses').insert({ owner_id: profile.id, car_id: car.id, kind: 'manutencao', amount_cents: cents, spent_on: today, km: k, note: it.title.slice(0, 120) });
      if (x) setError(`Marquei como feito, mas não deu pra lançar o gasto: ${friendlyError(x)}`);
    }
    setMsg(`${it.title}: feito hoje${k != null ? ` aos ${fmtKm(k)} km` : ''}.${cents ? ' Gasto lançado.' : ''}`);
    setOpenId(null); setDoneKm(''); setDoneCost('');
    await load(); await check();
  }

  async function saveIntervals(it: MaintItem) {
    setError(null);
    const a = ikm.trim() ? parseKm(ikm) : null, b = idays.trim() ? Number(idays.replace(/\D/g, '')) : null;
    if (a == null && b == null) { setError('Coloque o intervalo em km, em dias, ou nos dois.'); return; }
    if ((a != null && (a < 500 || a > 500000)) || (b != null && (b < 7 || b > 3650))) { setError('Intervalo fora do normal. Km: 500 a 500.000; dias: 7 a 3.650.'); return; }
    const { error: e } = await db.from('car_maintenance').update({ interval_km: a, interval_days: b, notified: null }).eq('id', it.id);
    if (e) { setError(friendlyError(e)); return; }
    setMsg('Intervalo salvo.'); await load(); await check();
  }

  async function remove(id: string) {
    if (confirmDel !== id) { setConfirmDel(id); return; }
    const { error: e } = await db.from('car_maintenance').delete().eq('id', id);
    setConfirmDel(null); setOpenId(null);
    if (e) { setError(friendlyError(e)); return; }
    await load();
  }

  const groups = groupMaintenance(items, km, today);
  const have = new Set(items.filter((i) => i.kind !== 'outro').map((i) => i.kind));
  const open = items.find((i) => i.id === openId) ?? null;
  const toggle = (it: MaintItem) => {
    if (openId === it.id) { setOpenId(null); return; }
    setOpenId(it.id); setDoneKm(km != null ? String(km) : ''); setDoneCost(''); setIkm(it.interval_km != null ? String(it.interval_km) : ''); setIdays(it.interval_days != null ? String(it.interval_days) : '');
    setConfirmDel(null); setError(null);
  };

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <Mono>{car.make} {car.model}</Mono>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>Quilometragem atual</Text>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}><Field label="Km do painel" value={kmText} onChangeText={(v) => setKmText(fmtKm(parseKm(v)))} keyboardType="number-pad" placeholder="Ex.: 81.000" /></View>
          <View style={{ width: 130 }}><Button title="Atualizar km" onPress={saveKm} /></View>
        </View>
        <Text style={{ color: colors.textDim, fontSize: 12 }}>Atualize de vez em quando: é com o km que o app sabe quando a troca chega. Só você vê.</Text>
        <ErrorText>{error}</ErrorText>
        {msg && <Text style={{ color: colors.neon, fontWeight: '700' }} accessibilityLiveRegion="polite">{msg}</Text>}
      </Card>

      {!loaded ? <Body dim>Carregando…</Body> : groups.length === 0 ? (
        <Card><Body dim>Nenhum cuidado na lista ainda. Adicione óleo, filtros, pastilhas, bateria... e o app avisa quando estiver chegando a hora.</Body></Card>
      ) : groups.map((g) => (
        <Section key={g.state} title={`${g.label} · ${g.rows.length}`} defaultOpen={g.state === 'vencida' || g.state === 'em_breve' || g.rows.length <= 3}>
          <View style={{ gap: 8 }}>
            {g.rows.map(({ item: it, st }) => (
              <View key={it.id} style={{ borderWidth: 1, borderColor: openId === it.id ? 'rgba(201,238,98,0.45)' : colors.line, borderRadius: 16, backgroundColor: colors.panelAlt }}>
                <Pressable onPress={() => toggle(it)} accessibilityRole="button" accessibilityLabel={`${maintLabel(it.kind, it.title)}: ${STATE_LABEL[st.state]}. ${st.text}`}
                           style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, minHeight: 60 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{maintLabel(it.kind, it.title)}</Text>
                    <Text style={{ color: colors.textDim, fontSize: 12 }}>{st.text}</Text>
                  </View>
                  <Pill state={st.state} />
                </Pressable>
                {open?.id === it.id && (
                  <View style={{ padding: 12, paddingTop: 0, gap: 10 }}>
                    {nextText(st) ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{nextText(st)}</Text> : null}
                    <Label>Fiz agora</Label>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}><Field label="Km da troca" value={doneKm} onChangeText={(v) => setDoneKm(v.replace(/\D/g, '').slice(0, 7))} keyboardType="number-pad" /></View>
                      <View style={{ flex: 1 }}><Field label="Gasto (R$, opcional)" value={doneCost} onChangeText={setDoneCost} keyboardType="decimal-pad" placeholder="Ex.: 180" /></View>
                    </View>
                    <Button title="Marcar como feito hoje" onPress={() => markDone(it)} />
                    <Label>A cada quanto?</Label>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}><Field label="Km" value={ikm} onChangeText={(v) => setIkm(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" placeholder="Ex.: 10000" /></View>
                      <View style={{ flex: 1 }}><Field label="Dias" value={idays} onChangeText={(v) => setIdays(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Ex.: 365" /></View>
                    </View>
                    <Button title="Salvar intervalo" variant="secondary" onPress={() => saveIntervals(it)} />
                    <Pressable onPress={() => remove(it.id)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
                      <Text style={{ color: confirmDel === it.id ? colors.danger : colors.textMuted, fontWeight: '700' }}>{confirmDel === it.id ? 'Toque de novo pra tirar da lista' : 'Tirar da lista'}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
          </View>
        </Section>
      ))}

      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Adicionar cuidado</Text>
        {!adding ? <Button title="+ Escolher da lista" variant="secondary" onPress={() => { setAdding(true); setError(null); }} /> : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {MAINT_PRESETS.filter((p) => !have.has(p.id)).map((p) => <Chip key={p.id} label={p.label} onPress={() => addItem(p.id)} />)}
            </View>
            <Field label="Outro (nome do cuidado)" value={customTitle} onChangeText={setCustomTitle} maxLength={60} placeholder="Ex.: Troca do óleo do câmbio" />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Adicionar outro" variant="secondary" disabled={customTitle.trim().length < 2} onPress={() => addItem('outro')} /></View>
              <View style={{ flex: 1 }}><Button title="Fechar" variant="secondary" onPress={() => setAdding(false)} /></View>
            </View>
          </>
        )}
        <Text style={{ color: colors.textDim, fontSize: 12 }}>Os intervalos são sugestões comuns. Confira o manual do seu carro e ajuste em cada item.</Text>
      </Card>
    </View>
  );
}

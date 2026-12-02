// Aba "Ficha": ficha do carro (km, cv, câmbio), placar do projeto (previsto x realizado), dinamômetro,
// "a base aguenta o sonho?" e as modificações por fase (o que quer fazer, o que já comprou e o que já está no carro).
// Tudo aqui é só do dono: valores nunca saem daqui. Só o NOME das mods "No carro" aparece no perfil (dá pra esconder).
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Label, Mono, Pills } from '../ui';
import { Section } from '../Section';
import { db } from '../../lib/db';
import { friendlyError } from '../../lib/errors.ts';
import { useSession } from '../../lib/session';
import { colors, fonts } from '../../theme/tokens.ts';
import {
  BASE_ITEMS, BASE_STATES, MOD_STATUS, STAGES, basePending, brDate, dynoGain, formatBRL, isoDate, modsOfStage, parseBRL,
  projectTotals, projectValue, type Dyno, type Mod, type ModStatus, type Stage,
} from '../../lib/carProject.ts';

export interface SheetCar { id: string; make: string; model: string; year?: string | number | null; fipe_price?: string | null }

interface Sheet { km: number | null; power_hp: number | null; gearbox: 'manual' | 'automatico' | null; notes: string | null; base_check: Record<string, string>; show_mods: boolean }
const EMPTY_SHEET: Sheet = { km: null, power_hp: null, gearbox: null, notes: null, base_check: {}, show_mods: true };

const statusColor = (s: ModStatus) => (s === 'instalada' ? colors.neon : s === 'guardada' ? '#3FA0FF' : colors.textMuted);
const reais = (c: number) => (c ? String(c / 100).replace('.', ',') : '');

function Bar({ value, color = colors.neon }: { value: number; color?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.panelAlt, overflow: 'hidden' }}>
      <View style={{ height: 8, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: color, borderRadius: 4 }} />
    </View>
  );
}

function ModRow({ m, onSave, onDelete }: { m: Mod; onSave: (id: string, patch: Partial<Mod>) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [planned, setPlanned] = useState(reais(m.planned_cents));
  const [spent, setSpent] = useState(reais(m.spent_cents));
  const [shop, setShop] = useState(m.shop ?? '');
  const [note, setNote] = useState(m.note ?? '');
  const [confirm, setConfirm] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const st = MOD_STATUS.find((s) => s.id === m.status)!;

  function cycle() {
    const next: ModStatus = m.status === 'quero' ? 'guardada' : m.status === 'guardada' ? 'instalada' : 'quero';
    onSave(m.id, { status: next, installed_on: next === 'instalada' ? (m.installed_on ?? isoDate(new Date())) : null });
  }
  async function saveEdit() {
    const p = planned.trim() ? parseBRL(planned) : 0, s = spent.trim() ? parseBRL(spent) : 0;
    if (p == null || s == null) { setBad('Valor inválido. Use só números (ex.: 1.200,50).'); return; }
    setBad(null);
    await onSave(m.id, { planned_cents: p, spent_cents: s, shop: shop.trim() || null, note: note.trim() || null });
    setOpen(false);
  }
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}
                   accessibilityLabel={`${m.title}, ${st.label}. Toque pra editar`} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} numberOfLines={2}>{m.title}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12 }} numberOfLines={1}>
            {m.planned_cents ? `Previsto ${formatBRL(m.planned_cents, true)}` : 'Sem previsão'}
            {m.spent_cents ? ` · Gasto ${formatBRL(m.spent_cents, true)}` : ''}{m.shop ? ` · ${m.shop}` : ''}
          </Text>
        </Pressable>
        <Pressable onPress={cycle} accessibilityRole="button" accessibilityLabel={`${st.label}. Toque pra mudar`}
                   style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, justifyContent: 'center',
                            borderColor: statusColor(m.status), backgroundColor: m.status === 'instalada' ? 'rgba(201,238,98,0.12)' : 'transparent' }}>
          <Text style={{ color: statusColor(m.status), fontSize: 12, fontWeight: '800' }}>{st.short}</Text>
        </Pressable>
      </View>
      {open && (
        <View style={{ gap: 10 }}>
          <Label>Situação</Label>
          <Pills options={MOD_STATUS.map((s) => ({ value: s.id, label: s.label }))} value={m.status}
                 onChange={(v) => onSave(m.id, { status: v, installed_on: v === 'instalada' ? (m.installed_on ?? isoDate(new Date())) : null })} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Field label="Previsto (R$)" value={planned} onChangeText={setPlanned} keyboardType="decimal-pad" placeholder="Ex.: 4.800" /></View>
            <View style={{ flex: 1 }}><Field label="Gasto (R$)" value={spent} onChangeText={setSpent} keyboardType="decimal-pad" placeholder="Ex.: 4.650" /></View>
          </View>
          <Field label="Quem faz / onde comprou (opcional)" value={shop} onChangeText={setShop} maxLength={60} />
          <Field label="Anotação (opcional)" value={note} onChangeText={setNote} maxLength={300} />
          {m.installed_on ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>No carro desde {brDate(m.installed_on)}</Text> : null}
          <ErrorText>{bad}</ErrorText>
          <Button title="Salvar" onPress={saveEdit} />
          <Button title={confirm ? 'Toque de novo pra apagar' : 'Apagar da lista'} variant="secondary" color={colors.danger}
                  onPress={() => { if (!confirm) { setConfirm(true); return; } onDelete(m.id); }} />
        </View>
      )}
    </View>
  );
}

export function FichaTab({ car }: { car: SheetCar }) {
  const { profile } = useSession();
  const [sheet, setSheet] = useState<Sheet>(EMPTY_SHEET);
  const [mods, setMods] = useState<Mod[]>([]);
  const [dyno, setDyno] = useState<Dyno[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // campos de texto da ficha
  const [km, setKm] = useState(''); const [hp, setHp] = useState(''); const [notes, setNotes] = useState('');
  // dinamômetro novo
  const [dHp, setDHp] = useState(''); const [dTq, setDTq] = useState(''); const [dNote, setDNote] = useState('');
  // modificação nova (por fase)
  const [newTitle, setNewTitle] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError(null);
    const [s, m, d] = await Promise.all([
      db.from('car_sheets').select('km, power_hp, gearbox, notes, base_check, show_mods').eq('car_id', car.id).maybeSingle(),
      db.from('car_mods').select('id, stage, title, status, planned_cents, spent_cents, shop, note, installed_on').eq('car_id', car.id).order('created_at'),
      db.from('car_dyno').select('id, measured_on, power_hp, torque_kgfm, note').eq('car_id', car.id).order('measured_on'),
    ]);
    const err = s.error ?? m.error ?? d.error;
    if (err) setError(friendlyError(err));
    const sh = (s.data as Sheet | null) ?? EMPTY_SHEET;
    setSheet(sh); setKm(sh.km != null ? String(sh.km) : ''); setHp(sh.power_hp != null ? String(sh.power_hp) : ''); setNotes(sh.notes ?? '');
    setMods((m.data ?? []) as Mod[]); setDyno(((d.data ?? []) as (Dyno & { torque_kgfm: number | string | null })[]).map((x) => ({ ...x, torque_kgfm: x.torque_kgfm == null ? null : Number(x.torque_kgfm) })));
    setLoaded(true);
  }, [car.id]);
  useEffect(() => { setLoaded(false); load(); }, [load]);

  async function saveSheet(patch: Partial<Sheet>, okMsg?: string) {
    if (!profile) return;
    const next = { ...sheet, ...patch };
    const { error: e } = await db.from('car_sheets').upsert({
      car_id: car.id, owner_id: profile.id, km: next.km, power_hp: next.power_hp, gearbox: next.gearbox, notes: next.notes,
      base_check: next.base_check, show_mods: next.show_mods, updated_at: new Date().toISOString(),
    }, { onConflict: 'car_id' });
    if (e) { setError(friendlyError(e)); return false; }
    setSheet(next); setError(null); if (okMsg) setMsg(okMsg);
    return true;
  }

  async function saveFicha() {
    setMsg(null);
    const kmN = km.trim() ? Number(km.replace(/\D/g, '')) : null, hpN = hp.trim() ? Number(hp.replace(/\D/g, '')) : null;
    if (kmN != null && kmN > 2000000) { setError('Km muito alto. Confere o número.'); return; }
    if (hpN != null && (hpN < 10 || hpN > 3000)) { setError('Potência: de 10 a 3000 cv.'); return; }
    setBusy(true);
    await saveSheet({ km: kmN, power_hp: hpN, notes: notes.trim() || null }, 'Ficha salva.');
    setBusy(false);
  }

  async function addMod(stage: Stage, title: string) {
    const t = title.trim();
    if (t.length < 2 || !profile) { setError('Escreva o nome da modificação (pelo menos 2 letras).'); return; }
    const { data, error: e } = await db.from('car_mods').insert({ owner_id: profile.id, car_id: car.id, stage, title: t.slice(0, 80) })
      .select('id, stage, title, status, planned_cents, spent_cents, shop, note, installed_on').single();
    if (e || !data) { setError(friendlyError(e)); return; }
    setMods((l) => [...l, data as Mod]); setNewTitle((n) => ({ ...n, [stage]: '' })); setError(null);
  }
  async function saveMod(id: string, patch: Partial<Mod>) {
    const { error: e } = await db.from('car_mods').update(patch).eq('id', id);
    if (e) { setError(friendlyError(e)); return; }
    setMods((l) => l.map((m) => (m.id === id ? { ...m, ...patch } : m))); setError(null);
  }
  async function deleteMod(id: string) {
    const { error: e } = await db.from('car_mods').delete().eq('id', id);
    if (e) { setError(friendlyError(e)); return; }
    setMods((l) => l.filter((m) => m.id !== id));
  }
  async function addDyno() {
    if (!profile) return;
    const hpN = Number(dHp.replace(/\D/g, ''));
    if (!hpN || hpN < 10 || hpN > 3000) { setError('Coloque a potência medida em cv (de 10 a 3000).'); return; }
    const tq = dTq.trim() ? Number(dTq.replace(',', '.')) : null;
    if (tq != null && (!Number.isFinite(tq) || tq < 1 || tq > 999)) { setError('Torque inválido. Use kgfm (ex.: 24,5) ou deixe em branco.'); return; }
    const { data, error: e } = await db.from('car_dyno').insert({ owner_id: profile.id, car_id: car.id, power_hp: hpN, torque_kgfm: tq, note: dNote.trim() || null })
      .select('id, measured_on, power_hp, torque_kgfm, note').single();
    if (e || !data) { setError(friendlyError(e)); return; }
    const row = data as Dyno & { torque_kgfm: number | string | null };
    setDyno((l) => [...l, { ...row, torque_kgfm: row.torque_kgfm == null ? null : Number(row.torque_kgfm) }]);
    setDHp(''); setDTq(''); setDNote(''); setError(null);
  }
  async function deleteDyno(id: string) {
    const { error: e } = await db.from('car_dyno').delete().eq('id', id);
    if (!e) setDyno((l) => l.filter((d) => d.id !== id));
  }

  if (!loaded) return <Body dim>Abrindo a ficha…</Body>;
  const totals = projectTotals(mods);
  const value = projectValue(car.fipe_price, mods);
  const gain = dynoGain(dyno);
  const pending = basePending(sheet.base_check);
  const name = `${car.make} ${car.model}`.trim();

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{name}</Text>
          <Mono color={colors.textMuted}>SÓ VOCÊ VÊ OS VALORES</Mono>
        </View>
        {value.total != null ? (
          <View style={{ gap: 4 }}>
            <Text style={{ color: colors.textMuted, fontSize: 12, fontFamily: fonts.mono }}>VALOR REAL ESTIMADO DO PROJETO</Text>
            <Text style={{ color: colors.neon, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 }}>{formatBRL(value.total, true)}</Text>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>Tabela FIPE {formatBRL(value.fipe ?? 0, true)} + {formatBRL(value.upgrades, true)} em melhorias no carro</Text>
          </View>
        ) : (
          <Body dim>Monte a ficha pela tabela FIPE na aba Carro pra ver o valor real do projeto (FIPE + o que você já colocou no carro).</Body>
        )}
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>Gasto <Text style={{ color: colors.text, fontWeight: '800' }}>{formatBRL(totals.spent, true)}</Text></Text>
            <Text style={{ color: colors.textDim, fontSize: 13 }}>Previsto <Text style={{ color: colors.text, fontWeight: '800' }}>{formatBRL(totals.planned, true)}</Text></Text>
          </View>
          <Bar value={totals.planned ? totals.spent / totals.planned : 0} color={totals.over > 0 && totals.spent > totals.planned ? colors.warn : colors.neon} />
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {totals.planned === 0 ? 'Adicione modificações com o valor previsto pra acompanhar.'
              : `Ainda falta ${formatBRL(totals.remaining, true)} do que está previsto${totals.over > 0 ? ` · estourou ${formatBRL(totals.over, true)} em itens que já saíram` : ''}.`}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {MOD_STATUS.map((s) => (
            <View key={s.id} style={{ paddingHorizontal: 12, minHeight: 34, borderRadius: 17, borderWidth: 1, borderColor: statusColor(s.id), justifyContent: 'center' }}>
              <Text style={{ color: statusColor(s.id), fontSize: 12, fontWeight: '800' }}>{totals.counts[s.id]} {s.short.toLowerCase()}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Ficha do carro</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Km" value={km} onChangeText={(v) => setKm(v.replace(/\D/g, '').slice(0, 7))} keyboardType="number-pad" placeholder="Ex.: 180000" /></View>
          <View style={{ flex: 1 }}><Field label="Potência hoje (cv)" value={hp} onChangeText={(v) => setHp(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Ex.: 180" /></View>
        </View>
        <Label>Câmbio</Label>
        <Pills options={[{ value: 'manual', label: 'Manual' }, { value: 'automatico', label: 'Automático' }]} value={sheet.gearbox ?? ('' as 'manual')}
               onChange={(v) => saveSheet({ gearbox: v })} />
        <Field label="Detalhes (opcional)" value={notes} onChangeText={setNotes} maxLength={500} multiline placeholder="Ex.: motor AP 2.0 turbo, escape inox, instalação 2025" />
        <Button title="Salvar ficha" onPress={saveFicha} loading={busy} />
        {msg && <Text style={{ color: colors.neon, fontWeight: '700' }} accessibilityLiveRegion="polite">{msg}</Text>}
        <Label>Perfil</Label>
        <Pills options={[{ value: 1, label: 'Mostrar o nome das mods no carro' }, { value: 0, label: 'Esconder' }]} value={sheet.show_mods ? 1 : 0}
               onChange={(v) => saveSheet({ show_mods: v === 1 })} />
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>Quem abrir o seu perfil vê só o nome do que já está no carro. Valores, km e potência ficam só com você.</Text>
      </Card>
      <ErrorText>{error}</ErrorText>

      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Dinamômetro</Text>
        <Body dim>Passou no dinamômetro? Registre os números reais. A primeira medição vira o "antes" e cada nova mostra quanto o projeto ganhou.</Body>
        {gain && (
          <Text style={{ color: colors.neon, fontSize: 18, fontWeight: '800' }}>
            {gain.before.power_hp} → {gain.now.power_hp} cv  ({gain.hp >= 0 ? '+' : ''}{gain.hp} cv · {gain.pct >= 0 ? '+' : ''}{gain.pct}%)
          </Text>
        )}
        {dyno.map((d, i) => (
          <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{d.power_hp} cv{d.torque_kgfm != null ? ` · ${String(d.torque_kgfm).replace('.', ',')} kgfm` : ''}{i === 0 ? '  (antes)' : ''}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>{brDate(d.measured_on)}{d.note ? ` · ${d.note}` : ''}</Text>
            </View>
            <Pressable onPress={() => deleteDyno(d.id)} accessibilityRole="button" accessibilityLabel="Apagar medição" hitSlop={8}
                       style={{ minHeight: 40, minWidth: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.textMuted, fontSize: 20 }}>×</Text>
            </Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Potência (cv)" value={dHp} onChangeText={(v) => setDHp(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Torque (kgfm)" value={dTq} onChangeText={setDTq} keyboardType="decimal-pad" placeholder="opcional" /></View>
        </View>
        <Field label="Observação (opcional)" value={dNote} onChangeText={setDNote} maxLength={120} placeholder="Ex.: pós-remap, 1,2 bar" />
        <Button title="+ Registrar medição" variant="secondary" onPress={addDyno} />
      </Card>

      <Card style={{ gap: 6 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>A base aguenta o sonho?</Text>
        <Body dim>"Revisar" e "Não sei" viram pendência na fase 0 (base saudável), antes de gastar em peça bonita.</Body>
        {BASE_ITEMS.map((it) => (
          <View key={it.id} style={{ borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 8, gap: 6 }}>
            <Text style={{ color: colors.text }}>{it.label}</Text>
            <Pills options={BASE_STATES.map((s) => ({ value: s.id, label: s.label }))} value={(sheet.base_check[it.id] ?? '') as 'ok'}
                   onChange={(v) => saveSheet({ base_check: { ...sheet.base_check, [it.id]: v } })} />
          </View>
        ))}
      </Card>

      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 4 }}>Modificações por fase</Text>
      <Body dim>Toque na etiqueta pra mudar: Quero → Guardada (já comprei) → No carro. Toque no nome pra editar valores.</Body>
      {STAGES.map((st) => {
        const list = modsOfStage(mods, st.id);
        const installed = list.filter((m) => m.status === 'instalada').length;
        const ideas = st.ideas.filter((i) => !list.some((m) => m.title.toLowerCase() === i.toLowerCase())).slice(0, 4);
        return (
          <Section key={st.id} title={`Fase ${st.n} · ${st.label}`} count={list.length || undefined} defaultOpen={list.length > 0 || (st.id === 'base' && pending.length > 0)}
                   right={list.length ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{installed}/{list.length} no carro</Text> : undefined}>
            {st.id === 'base' && pending.length > 0 && (
              <View style={{ gap: 4 }}>
                {pending.map((p) => <Text key={p} style={{ color: colors.warnText, fontSize: 13 }}>• Revisar: {p}</Text>)}
              </View>
            )}
            {list.map((m) => <ModRow key={m.id} m={m} onSave={saveMod} onDelete={deleteMod} />)}
            {ideas.length > 0 && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {ideas.map((i) => (
                  <Pressable key={i} onPress={() => addMod(st.id, i)} accessibilityRole="button" accessibilityLabel={`Adicionar ${i}`}
                             style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1, borderColor: colors.line, borderStyle: 'dashed', justifyContent: 'center' }}>
                    <Text style={{ color: colors.textDim, fontSize: 13 }}>+ {i}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field label="Outra modificação" value={newTitle[st.id] ?? ''} onChangeText={(v) => setNewTitle((n) => ({ ...n, [st.id]: v }))} maxLength={80}
                       placeholder="Ex.: Coilover" returnKeyType="done" onSubmitEditing={() => addMod(st.id, newTitle[st.id] ?? '')} />
              </View>
              <View style={{ width: 96 }}><Button title="Adicionar" variant="secondary" onPress={() => addMod(st.id, newTitle[st.id] ?? '')} /></View>
            </View>
          </Section>
        );
      })}
    </View>
  );
}

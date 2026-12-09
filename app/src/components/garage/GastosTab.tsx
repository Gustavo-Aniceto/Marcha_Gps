// Aba "Gastos": combustível, manutenção, seguro, pedágio... por mês, com o total e quanto foi pra cada coisa.
// Só do dono. Não tem comparação com outras pessoas.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Field, Label, Mono } from '../ui';
import { db } from '../../lib/db';
import { friendlyError } from '../../lib/errors.ts';
import { useSession } from '../../lib/session';
import { colors } from '../../theme/tokens.ts';
import { haptic } from '../../lib/haptics';
import { createUndoable } from '../../lib/undo';
import {
  EXPENSE_KINDS, addDays, brDate, costPerKm, expenseBreakdown, expenseLabel, formatBRL, isoDate, monthKey, monthLabel, monthRange,
  parseBRL, parseBrDate, shiftMonth, type Expense, type ExpenseKind,
} from '../../lib/carProject.ts';

export interface ExpenseCar { id: string; make: string; model: string }

const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
             style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, justifyContent: 'center',
                                        borderColor: on ? 'rgba(201,238,98,0.55)' : colors.line,
                                        backgroundColor: on ? 'rgba(201,238,98,0.12)' : colors.panelAlt, opacity: pressed ? 0.8 : 1 })}>
    <Text style={{ color: on ? colors.neon : colors.textDim, fontSize: 13, fontWeight: '600' }}>{label}</Text>
  </Pressable>
);

export function GastosTab({ car }: { car: ExpenseCar }) {
  const { profile } = useSession();
  const today = isoDate(new Date());
  const [month, setMonth] = useState(monthKey(today));
  const [list, setList] = useState<Expense[]>([]);
  const [allTime, setAllTime] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [kind, setKind] = useState<ExpenseKind>('combustivel');
  const [value, setValue] = useState('');
  const [when, setWhen] = useState<'hoje' | 'ontem' | 'outro'>('hoje');
  const [other, setOther] = useState('');
  const [km, setKm] = useState('');
  const [note, setNote] = useState('');
  const [hidden, setHidden] = useState<string[]>([]);       // apagados na tela, esperando o "Desfazer" acabar
  const pendingDel = useRef<{ id: string; u: ReturnType<typeof createUndoable> } | null>(null);
  useEffect(() => () => { pendingDel.current?.u.flush(); }, []);

  const load = useCallback(async () => {
    const { from, to } = monthRange(month);
    const [m, all] = await Promise.all([
      db.from('car_expenses').select('id, kind, amount_cents, spent_on, km, note').eq('car_id', car.id).gte('spent_on', from).lt('spent_on', to)
        .order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
      db.from('car_expenses').select('amount_cents').eq('car_id', car.id),
    ]);
    const err = m.error ?? all.error;
    if (err) setError(friendlyError(err));
    setList((m.data ?? []) as Expense[]);
    setAllTime(((all.data ?? []) as { amount_cents: number }[]).reduce((s, x) => s + x.amount_cents, 0));
    setLoaded(true);
  }, [car.id, month]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setMsg(null);
    if (!profile) return;
    const cents = parseBRL(value);
    if (!cents || cents <= 0) { setError('Coloque o valor gasto (ex.: 250 ou 89,90).'); return; }
    if (cents > 100000000) { setError('Valor alto demais. Confere os números.'); return; }
    const day = when === 'hoje' ? today : when === 'ontem' ? addDays(today, -1) : parseBrDate(other);
    if (!day) { setError('Data inválida. Use dia/mês, como 05/12 ou 05/12/2026 (não pode ser no futuro).'); return; }
    const kmN = km.trim() ? Number(km.replace(/\D/g, '')) : null;
    if (kmN != null && kmN > 2000000) { setError('Km muito alto. Confere o número.'); return; }
    setError(null);
    const { error: e } = await db.from('car_expenses').insert({
      owner_id: profile.id, car_id: car.id, kind, amount_cents: cents, spent_on: day, km: kmN, note: note.trim() || null,
    });
    if (e) { setError(friendlyError(e)); return; }
    setValue(''); setKm(''); setNote(''); setOther(''); setWhen('hoje');
    setMsg(`${expenseLabel(kind)}: ${formatBRL(cents)} lançado em ${brDate(day)}.`);
    if (monthKey(day) !== month) setMonth(monthKey(day)); else await load();
  }
  function remove(id: string) {
    pendingDel.current?.u.flush();      // um "Desfazer" por vez: o anterior vira definitivo
    haptic('warn');
    setHidden((h) => [...h, id]);
    const u = createUndoable(async () => {
      const { error: e } = await db.from('car_expenses').delete().eq('id', id);
      if (pendingDel.current?.id === id) pendingDel.current = null;
      if (e) { setError(friendlyError(e)); setHidden((h) => h.filter((x) => x !== id)); return; }
      await load();
      setHidden((h) => h.filter((x) => x !== id));
    });
    pendingDel.current = { id, u };
  }
  function undoRemove() {
    const p = pendingDel.current;
    if (p?.u.undo()) { setHidden((h) => h.filter((x) => x !== p.id)); pendingDel.current = null; haptic('tap'); }
  }

  const shown = list.filter((e) => !hidden.includes(e.id));
  const b = expenseBreakdown(shown);
  const perKm = costPerKm(shown);
  const isNow = month === monthKey(today);

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => setMonth(shiftMonth(month, -1))} accessibilityRole="button" accessibilityLabel="Mês anterior"
                     style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panelAlt }}>
            <Text style={{ color: colors.text, fontSize: 22 }}>‹</Text>
          </Pressable>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{monthLabel(month)}</Text>
          <Pressable onPress={() => !isNow && setMonth(shiftMonth(month, 1))} disabled={isNow} accessibilityRole="button" accessibilityLabel="Próximo mês"
                     style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panelAlt, opacity: isNow ? 0.35 : 1 }}>
            <Text style={{ color: colors.text, fontSize: 22 }}>›</Text>
          </Pressable>
        </View>
        <View>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>Total no mês · {car.make} {car.model}</Text>
          <Text style={{ color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -1 }} accessibilityLiveRegion="polite">{formatBRL(b.total)}</Text>
        </View>
        {!loaded ? <Body dim>Carregando…</Body> : b.rows.length === 0 ? (
          <Body dim>Nenhum gasto lançado neste mês.</Body>
        ) : (
          <View style={{ gap: 10 }}>
            {b.rows.map((r) => (
              <View key={r.kind} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: colors.text }}>{expenseLabel(r.kind)}</Text>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{formatBRL(r.cents)}</Text>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.panelAlt, overflow: 'hidden' }}>
                  <View style={{ height: 6, width: `${Math.max(3, Math.round(r.share * 100))}%`, backgroundColor: colors.neon, borderRadius: 3 }} />
                </View>
              </View>
            ))}
          </View>
        )}
        {perKm != null && <Mono color={colors.textMuted}>CUSTO NO MÊS: {formatBRL(perKm)} POR KM RODADO</Mono>}
        {allTime != null && allTime > 0 && <Text style={{ color: colors.textMuted, fontSize: 12 }}>Desde o começo: {formatBRL(allTime, true)} lançados neste carro.</Text>}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Lançar gasto</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EXPENSE_KINDS.map((k) => <Chip key={k.id} label={k.label} on={kind === k.id} onPress={() => setKind(k.id)} />)}
        </View>
        <Field label="Valor (R$)" value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="Ex.: 250 ou 89,90" />
        <Label>Quando</Label>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="Hoje" on={when === 'hoje'} onPress={() => setWhen('hoje')} />
          <Chip label="Ontem" on={when === 'ontem'} onPress={() => setWhen('ontem')} />
          <Chip label="Outro dia" on={when === 'outro'} onPress={() => setWhen('outro')} />
        </View>
        {when === 'outro' && <Field label="Dia (dia/mês ou dia/mês/ano)" value={other} onChangeText={setOther} placeholder="Ex.: 28/11" keyboardType="numbers-and-punctuation" />}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Km do carro (opcional)" value={km} onChangeText={(v) => setKm(v.replace(/\D/g, '').slice(0, 7))} keyboardType="number-pad" /></View>
        </View>
        <Field label="Anotação (opcional)" value={note} onChangeText={setNote} maxLength={120} placeholder="Ex.: troca de óleo e filtros" />
        <ErrorText>{error}</ErrorText>
        {msg && <Text style={{ color: colors.neon, fontWeight: '700' }} accessibilityLiveRegion="polite">{msg}</Text>}
        <Button title="Lançar" onPress={add} />
      </Card>

      {hidden.length > 0 && (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} >
          <Text style={{ color: colors.textDim, flex: 1, fontSize: 14 }} accessibilityLiveRegion="polite">Lançamento apagado.</Text>
          <Pressable onPress={undoRemove} accessibilityRole="button" accessibilityLabel="Desfazer, trazer o lançamento de volta"
                     style={{ minHeight: 44, minWidth: 48, paddingHorizontal: 10, justifyContent: 'center' }}>
            <Text style={{ color: colors.neon, fontWeight: '700', fontSize: 14 }}>Desfazer</Text>
          </Pressable>
        </Card>
      )}
      {shown.length > 0 && (
        <Card style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Lançamentos de {monthLabel(month)}</Text>
          {shown.map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{expenseLabel(e.kind)}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }} numberOfLines={2}>{brDate(e.spent_on)}{e.km != null ? ` · ${e.km} km` : ''}{e.note ? ` · ${e.note}` : ''}</Text>
              </View>
              <Text style={{ color: colors.text, fontWeight: '800' }}>{formatBRL(e.amount_cents)}</Text>
              <Pressable onPress={() => remove(e.id)} accessibilityRole="button" accessibilityLabel="Apagar lançamento"
                         style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: colors.textMuted, fontSize: 20, fontWeight: '700' }}>×</Text>
              </Pressable>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

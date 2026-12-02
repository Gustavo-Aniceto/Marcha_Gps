// Caixa de mensagens (só Adm Master): sugestões e dúvidas que a galera mandou. Responde, marca como vista ou arquiva.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Body, Button, Card, ErrorText, Field, Pills, Screen, Title } from '../src/components/ui';
import { db } from '../src/lib/db';
import { useSession } from '../src/lib/session';
import { friendlyError } from '../src/lib/errors.ts';
import { ago } from '../src/lib/social';
import { FEEDBACK_REPLY_MAX, kindLabel, type MasterFeedback } from '../src/lib/feedback.ts';
import { colors, fonts } from '../src/theme/tokens.ts';

type Tab = 'open' | 'done' | 'archived';
const EMPTY: Record<Tab, string> = { open: 'Nenhuma mensagem esperando.', done: 'Nada respondido ainda.', archived: 'Nada arquivado.' };

export default function Mensagens() {
  const { profile } = useSession();
  const [tab, setTab] = useState<Tab>('open');
  const [items, setItems] = useState<MasterFeedback[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null); setItems(null);
    const { data, error: e } = await db.rpc('master_feedback', { p_status: tab });
    if (e) setError(friendlyError(e)); else setItems((data ?? []) as MasterFeedback[]);
  }, [tab]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!profile?.is_master) {
    return <Screen><Title back>Mensagens</Title><Body dim>Só o Adm Master vê essa tela.</Body></Screen>;
  }
  return (
    <Screen>
      <Title back sub="Sugestões e dúvidas da galera">Mensagens</Title>
      <Pills<Tab> options={[{ value: 'open', label: 'Abertas' }, { value: 'done', label: 'Respondidas' }, { value: 'archived', label: 'Arquivadas' }]}
                  value={tab} onChange={setTab} />
      <ErrorText>{error}</ErrorText>
      {items === null ? <ActivityIndicator color={colors.neon} /> : items.length === 0 ? (
        <Card><Body dim>{EMPTY[tab]}</Body></Card>
      ) : items.map((m) => <MessageCard key={m.id} m={m} onChanged={load} />)}
    </Screen>
  );
}

function MessageCard({ m, onChanged }: { m: MasterFeedback; onChanged: () => void }) {
  const [answering, setAnswering] = useState(false);
  const [reply, setReply] = useState(m.reply ?? '');
  const [busy, setBusy] = useState<null | 'reply' | 'visto' | 'arquivado' | 'novo'>(null);
  const [error, setError] = useState<string | null>(null);

  async function setStatus(s: 'visto' | 'arquivado' | 'novo') {
    setBusy(s); setError(null);
    const { error: e } = await db.rpc('set_feedback_status', { p_id: m.id, p_status: s });
    setBusy(null);
    if (e) setError(friendlyError(e)); else onChanged();
  }
  async function send() {
    if (!reply.trim()) { setError('Escreve a resposta.'); return; }
    setBusy('reply'); setError(null);
    const { error: e } = await db.rpc('reply_feedback', { p_id: m.id, p_reply: reply.trim() });
    setBusy(null);
    if (e) setError(friendlyError(e)); else onChanged();
  }

  return (
    <Card accent={m.status === 'novo' ? colors.neon : undefined} style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: colors.text, fontWeight: '800', flex: 1 }}>{kindLabel(m.kind)} de @{m.username}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12 }}>há {ago(m.created_at)}</Text>
      </View>
      <Text style={{ color: colors.textDim }} selectable>{m.body}</Text>
      {m.reply && !answering && (
        <View style={{ borderLeftWidth: 3, borderLeftColor: colors.neon, paddingLeft: 10, gap: 2 }}>
          <Text style={{ color: colors.neon, fontSize: 12, fontWeight: '800' }}>Sua resposta · há {m.replied_at ? ago(m.replied_at) : ''}</Text>
          <Text style={{ color: colors.text }}>{m.reply}</Text>
        </View>
      )}
      <ErrorText>{error}</ErrorText>
      {answering ? (
        <View style={{ gap: 8 }}>
          <Field label={`Resposta (${reply.length}/${FEEDBACK_REPLY_MAX})`} value={reply} onChangeText={setReply} maxLength={FEEDBACK_REPLY_MAX}
                 multiline style={{ minHeight: 90, textAlignVertical: 'top' }} placeholder="A pessoa recebe um aviso com a resposta." />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Enviar resposta" onPress={send} loading={busy === 'reply'} /></View>
            <View style={{ flex: 1 }}><Button title="Cancelar" variant="secondary" onPress={() => setAnswering(false)} /></View>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 120 }}>
            <Button title={m.reply ? 'Editar resposta' : 'Responder'} onPress={() => setAnswering(true)} />
          </View>
          {m.status === 'novo' && (
            <View style={{ flex: 1, minWidth: 120 }}><Button title="Marcar vista" variant="secondary" onPress={() => setStatus('visto')} loading={busy === 'visto'} /></View>
          )}
          {m.status !== 'arquivado' ? (
            <View style={{ flex: 1, minWidth: 120 }}><Button title="Arquivar" variant="secondary" onPress={() => setStatus('arquivado')} loading={busy === 'arquivado'} /></View>
          ) : (
            <View style={{ flex: 1, minWidth: 120 }}><Button title="Reabrir" variant="secondary" onPress={() => setStatus('novo')} loading={busy === 'novo'} /></View>
          )}
        </View>
      )}
    </Card>
  );
}

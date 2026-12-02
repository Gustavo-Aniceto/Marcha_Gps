// Sugestões e dúvidas: a pessoa escreve pro Adm Master e vê as respostas aqui mesmo.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Body, Button, Card, ErrorText, Field, Pills, Screen, Title } from '../src/components/ui';
import { Icon } from '../src/components/Icon';
import { db } from '../src/lib/db';
import { friendlyError } from '../src/lib/errors.ts';
import { ago } from '../src/lib/social';
import {
  FEEDBACK_KINDS, FEEDBACK_MAX, FEEDBACK_PER_DAY, cleanFeedback, feedbackProblem, kindLabel, statusLabel,
  type FeedbackKind, type MyFeedback,
} from '../src/lib/feedback.ts';
import { colors, fonts } from '../src/theme/tokens.ts';

export default function FaleConosco() {
  const [kind, setKind] = useState<FeedbackKind>('sugestao');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [list, setList] = useState<MyFeedback[] | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await db.rpc('my_feedback');
    if (e) setError(friendlyError(e)); else setList((data ?? []) as MyFeedback[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const problem = text.length > 0 ? feedbackProblem(text) : null;
  const hint = FEEDBACK_KINDS.find((k) => k.value === kind)?.hint;

  async function send() {
    const p = feedbackProblem(text);
    if (p) { setError(p); return; }
    setBusy(true); setError(null); setSent(false);
    const { error: e } = await db.rpc('send_feedback', { p_kind: kind, p_body: cleanFeedback(text) });
    setBusy(false);
    if (e) { setError(friendlyError(e)); return; }
    setText(''); setSent(true);
    load();
  }

  return (
    <Screen>
      <Title back sub="Fala direto com quem faz o Marcha GPS">Sugestões e dúvidas</Title>

      <Card style={{ gap: 12 }}>
        <Pills<FeedbackKind> options={FEEDBACK_KINDS.map((k) => ({ value: k.value, label: k.label }))} value={kind} onChange={setKind} />
        {hint ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{hint}</Text> : null}
        <Field label={`Sua mensagem (${text.length}/${FEEDBACK_MAX})`} value={text} onChangeText={(v) => { setText(v); setSent(false); setError(null); }}
               maxLength={FEEDBACK_MAX} multiline placeholder="Conta com calma. Quanto mais detalhe, melhor."
               style={{ minHeight: 120, textAlignVertical: 'top' }} />
        {problem ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{problem}</Text> : null}
        <ErrorText>{error}</ErrorText>
        {sent && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="check" size={16} color={colors.neon} />
            <Text style={{ color: colors.neon, fontWeight: '700', flex: 1 }}>Mensagem enviada! A resposta aparece aqui embaixo e você recebe um aviso.</Text>
          </View>
        )}
        <Button title="Enviar" onPress={send} loading={busy} disabled={feedbackProblem(text) !== null} />
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>
          Só o dono do app lê. Até {FEEDBACK_PER_DAY} mensagens por dia. Não mande senha nem dado de cartão.
        </Text>
      </Card>

      <Text style={{ color: colors.textDim, fontWeight: '700' }}>Minhas mensagens</Text>
      {list === null ? <ActivityIndicator color={colors.neon} /> : list.length === 0 ? (
        <Card><Body dim>Você ainda não mandou nenhuma mensagem.</Body></Card>
      ) : list.map((m) => (
        <Card key={m.id} accent={m.reply ? colors.neon : undefined} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: colors.text, fontWeight: '800', flex: 1 }}>{kindLabel(m.kind)}</Text>
            <Text style={{ color: m.reply ? colors.neon : colors.textMuted, fontFamily: fonts.mono, fontSize: 12 }}>
              {statusLabel(m.status)} · há {ago(m.created_at)}
            </Text>
          </View>
          <Text style={{ color: colors.textDim }}>{m.body}</Text>
          {m.reply && (
            <View style={{ borderLeftWidth: 3, borderLeftColor: colors.neon, paddingLeft: 10, gap: 2 }}>
              <Text style={{ color: colors.neon, fontSize: 12, fontWeight: '800' }}>Resposta do Marcha GPS</Text>
              <Text style={{ color: colors.text }}>{m.reply}</Text>
            </View>
          )}
        </Card>
      ))}
    </Screen>
  );
}

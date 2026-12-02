// Sugestão discreta de apoio ao desenvolvedor, no mapa. Só aparece depois de a pessoa já usar o app há uns dias
// (regras em lib/supportNudge.ts), nunca navegando, nunca pra quem já apoia. "Agora não" some por 21 dias.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Icon } from './Icon';
import { db } from '../lib/db';
import { useSession } from '../lib/session';
import { NUDGE_DELAY_MS, countOpen, parseNudge, shouldShowNudge, type NudgeState } from '../lib/supportNudge.ts';
import { colors } from '../theme/tokens.ts';

const KEY = 'marcha.apoio.sugestao';
const GOLD = '#F5C451';
let countedThisOpen = false; // uma contagem por abertura do app

async function load(): Promise<NudgeState> {
  try { return parseNudge(await AsyncStorage.getItem(KEY)); } catch { return parseNudge(null); }
}
async function save(s: NudgeState) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sem espaço: tudo bem */ }
}

export function SupportNudge({ enabled, bottom }: { enabled: boolean; bottom: number }) {
  const router = useRouter();
  const { profile } = useSession();
  const [show, setShow] = useState(false);
  const state = useRef<NudgeState | null>(null);
  const decided = useRef(false);

  useEffect(() => {
    if (!profile || countedThisOpen) return;
    countedThisOpen = true;
    load().then((s) => { const n = countOpen(s, Date.now()); state.current = n; save(n); });
  }, [profile]);

  useEffect(() => {
    if (!enabled || !profile || decided.current) return;
    const t = setTimeout(async () => {
      const s = state.current ?? await load();
      if (!shouldShowNudge({ state: s, joinedAt: profile.joined_at, now: Date.now(), tutorialDone: !!profile.tutorial_done, isSupporter: false })) {
        decided.current = true; return;
      }
      const { data, error } = await db.rpc('my_supporter').maybeSingle();
      if (error) return; // sem certeza se já apoia: não mostra agora, tenta na próxima abertura
      decided.current = true;
      if (data) return; // já apoia
      const next = { ...s, lastShownAt: Date.now() };
      state.current = next; save(next);
      setShow(true);
    }, NUDGE_DELAY_MS);
    return () => clearTimeout(t);
  }, [enabled, profile]);

  if (!show || !enabled) return null;
  const close = (never: boolean) => {
    if (never && state.current) { const n = { ...state.current, never: true }; state.current = n; save(n); }
    setShow(false);
  };
  return (
    <View style={[s.card, { bottom: bottom + 12 }]} accessibilityViewIsModal={false}>
      <View style={s.head}>
        <Icon name="heartFill" size={18} color={GOLD} />
        <Text style={s.title}>Curtindo o Marcha GPS?</Text>
      </View>
      <Text style={s.body}>
        Ele é feito por uma pessoa só. Um Pix de R$ 10 ajuda a manter o app e dá selo de apoiador, mais 5 convites e outras vantagens pra sempre.
      </Text>
      <View style={s.row}>
        <Pressable style={[s.btn, { backgroundColor: GOLD }]} accessibilityRole="button"
                   onPress={() => { close(false); router.push('/apoie' as never); }}>
          <Text style={[s.btnText, { color: '#1A1405' }]}>Conhecer</Text>
        </Pressable>
        <Pressable style={s.btn2} accessibilityRole="button" onPress={() => close(false)}>
          <Text style={s.btn2Text}>Agora não</Text>
        </Pressable>
      </View>
      <Pressable onPress={() => close(true)} accessibilityRole="button" hitSlop={8}>
        <Text style={s.never}>Não mostrar mais</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: { position: 'absolute', left: 14, right: 14, maxWidth: 480, alignSelf: 'center', padding: 14, gap: 8, borderRadius: 20,
          backgroundColor: 'rgba(20,21,24,0.97)', borderWidth: 1, borderColor: GOLD },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  body: { color: colors.textDim, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15, fontWeight: '800' },
  btn2: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineStrong },
  btn2Text: { color: colors.text, fontSize: 15, fontWeight: '700' },
  never: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 2 },
});

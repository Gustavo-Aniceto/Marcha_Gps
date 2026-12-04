// Tutorial do primeiro acesso (e "Como usar o app" no menu ☰ do mapa).
// Telas curtas, uma função por vez; arrastar pro lado ou tocar em Próximo.
// Na primeira vez (conta nova) é obrigatório: sem "Pular" e só termina no último passo. Depois, dá pra pular.
// ?guia=fundador abre o guia do fundador (como convidar com QR), que nunca é obrigatório.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path } from 'react-native-svg';
import { Button } from '../src/components/ui';
import { goBack } from '../src/lib/goBack';
import { db } from '../src/lib/db';
import { useSession } from '../src/lib/session';
import { FOUNDER_TUTORIAL, FOUNDER_TUTORIAL_KEY, installStep, TUTORIAL, TUTORIAL_KEY, type TutorialStep } from '../src/lib/tutorial.ts';
import { installGuide } from '../src/lib/installGuide.ts';
import { installInfo, promptInstall } from '../src/lib/pwa';
import { chrome, colors, fonts } from '../src/theme/tokens.ts';

const TONE: Record<TutorialStep['tone'], string> = {
  neon: colors.neon, report: chrome.report, warn: colors.warn, route: colors.route,
};

export default function Tutorial() {
  const router = useRouter();
  const { profile, refreshProfile } = useSession();
  const { primeira, guia } = useLocalSearchParams<{ primeira?: string; guia?: string }>();
  const founder = guia === 'fundador';
  const required = !founder && (primeira === '1' || profile?.tutorial_done === false);
  const [busy, setBusy] = useState(false);
  const { width } = useWindowDimensions();
  const pageW = Math.min(width, 560);
  const [i, setI] = useState(0);
  const [pageH, setPageH] = useState(0);
  const scroller = useRef<ScrollView>(null);
  // celular com o app ainda no navegador: a primeira tela ensina a instalar
  const [info, setInfo] = useState(() => installInfo());
  useEffect(() => {
    // o Chrome só libera o "Instalar" depois de um tempinho: confere de novo por alguns segundos
    let n = 0;
    const t = setInterval(() => {
      const x = installInfo();
      setInfo((old) => (old.kind === x.kind && old.canPrompt === x.canPrompt ? old : x));
      if (x.canPrompt || ++n >= 8) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, []);
  const guide = installGuide(info.kind, info.canPrompt);
  const steps = useMemo(() => (founder ? FOUNDER_TUTORIAL : guide ? [installStep(guide), ...TUTORIAL] : TUTORIAL),
                        [founder, guide?.kind, guide?.steps[0]]);
  const step = steps[Math.min(i, steps.length - 1)];
  const tone = TONE[step.tone];
  const last = i >= steps.length - 1;
  const [installMsg, setInstallMsg] = useState('');
  async function installNow() {
    const r = await promptInstall();
    setInstallMsg(r === 'accepted' ? 'Instalando… abra o Marcha GPS pelo ícone novo e entre de novo.' : r === 'dismissed' ? 'Sem problema: dá pra instalar depois pelo menu do Chrome (⋮).' : 'Use o menu ⋮ do Chrome → “Instalar app”.');
  }

  async function finish() {
    if (founder) {
      try { await AsyncStorage.setItem(FOUNDER_TUTORIAL_KEY, '1'); } catch { /* sem armazenamento */ }
      goBack(router, '/equipes');
      return;
    }
    try { await AsyncStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* sem armazenamento */ }
    if (profile?.tutorial_done === false) {
      setBusy(true);
      await db.rpc('mark_tutorial_done');
      await refreshProfile();
      router.replace('/');
      return;
    }
    goBack(router);
  }

  function go(n: number) {
    setI(n);
    scroller.current?.scrollTo({ x: n * pageW, animated: true });
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={[s.top, { width: pageW }]}>
        <Text style={s.count}>{i + 1} de {steps.length}</Text>
        {!last && !required && (
          <Pressable onPress={finish} accessibilityRole="button" hitSlop={12} style={s.skip}>
            <Text style={s.skipText}>Pular</Text>
          </Pressable>
        )}
      </View>

      <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
                  style={{ width: pageW, flex: 1 }} scrollEventThrottle={32}
                  onLayout={(e) => setPageH(e.nativeEvent.layout.height)}
                  onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / pageW))}
                  onScroll={(e) => { const n = Math.round(e.nativeEvent.contentOffset.x / pageW); if (n !== i) setI(n); }}>
        {steps.map((t) => (
          <ScrollView key={t.id} style={{ width: pageW, height: pageH || undefined }} contentContainerStyle={s.page}
                      showsVerticalScrollIndicator={false}
                      accessibilityLabel={`${t.title}. ${t.text}${t.list ? ' ' + t.list.join(' ') : ''}`}>
            <View style={[s.art, t.list && s.artSmall, { borderColor: TONE[t.tone] }]}>
              <Svg width={t.list ? 48 : 72} height={t.list ? 48 : 72} viewBox="0 0 24 24" fill="none" stroke={TONE[t.tone]} strokeWidth={1.6}
                   strokeLinecap="round" strokeLinejoin="round">
                <Path d={t.icon} />
              </Svg>
            </View>
            <Text style={[s.where, { color: TONE[t.tone] }]}>{t.where.toUpperCase()}</Text>
            <Text style={s.title} accessibilityRole="header">{t.title}</Text>
            <Text style={s.text}>{t.text}</Text>
            {t.list && (
              <View style={{ gap: 10 }}>
                {t.list.map((line, n) => (
                  <View key={n} style={s.item}>
                    <View style={[s.num, { borderColor: TONE[t.tone] }]}><Text style={[s.numText, { color: TONE[t.tone] }]}>{n + 1}</Text></View>
                    <Text style={s.itemText}>{line}</Text>
                  </View>
                ))}
                {t.id === 'instalar' && info.canPrompt && (
                  <Button title="Instalar agora" color={TONE[t.tone]} onPress={installNow} />
                )}
                {t.id === 'instalar' && !!installMsg && <Text style={s.text}>{installMsg}</Text>}
              </View>
            )}
          </ScrollView>
        ))}
      </ScrollView>

      <View style={[s.bottom, { width: pageW }]}>
        <View style={s.dots} accessibilityRole="adjustable" accessibilityLabel={`Passo ${i + 1} de ${steps.length}`}>
          {steps.map((t, n) => (
            <Pressable key={t.id} onPress={() => go(n)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Ir pro passo ${n + 1}`}>
              <View style={[s.dot, n === i && { width: 22, backgroundColor: tone }]} />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {i > 0 && (
            <View style={{ flex: 1 }}>
              <Button title="Voltar" variant="secondary" color={colors.holo} onPress={() => go(i - 1)} />
            </View>
          )}
          <View style={{ flex: 2 }}>
            <Button title={last ? (founder ? 'Entendi' : 'Começar') : 'Próximo'} color={tone} loading={busy} onPress={() => (last ? finish() : go(i + 1))} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 52 },
  count: { color: colors.textMuted, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1 },
  skip: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { color: colors.holo, fontSize: 16, fontWeight: '600' },
  page: { flexGrow: 1, paddingHorizontal: 28, paddingVertical: 12, justifyContent: 'center', gap: 14 },
  item: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  numText: { fontFamily: fonts.mono, fontSize: 13, fontWeight: '700' },
  itemText: { flex: 1, color: colors.text, fontSize: 16, lineHeight: 23 },
  artSmall: { width: 88, height: 88, borderRadius: 44, marginBottom: 4 },
  art: { width: 132, height: 132, borderRadius: 66, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
         backgroundColor: colors.panel, marginBottom: 12 },
  where: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1 },
  title: { color: colors.text, fontFamily: fonts.display, fontWeight: '800', letterSpacing: -0.3, fontSize: 28, lineHeight: 34 },
  text: { color: colors.textDim, fontSize: 17, lineHeight: 25 },
  bottom: { paddingHorizontal: 20, paddingBottom: 12, gap: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, minHeight: 24, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
});

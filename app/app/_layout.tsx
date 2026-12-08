import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
// só o português (o pacote inteiro trazia todas as línguas e deixava o app ~4 MB mais pesado)
import { ChakraPetch_700Bold } from '@expo-google-fonts/chakra-petch';
import { ShareTechMono_400Regular } from '@expo-google-fonts/share-tech-mono';
import { SessionProvider, useSession } from '../src/lib/session';
import { NavigationProvider } from '../src/lib/navigation';
import { clearPendingInvite, loadPendingInvite } from '../src/lib/pendingInvite';
import { db } from '../src/lib/db';
import { MapSettingsProvider } from '../src/lib/mapSettings';
import { colors } from '../src/theme/tokens.ts';
import { installErrorReporting, reportError, setErrorScreen } from '../src/lib/reportErrors';
import { registerServiceWorker } from '../src/lib/pwa';
import { useAutoUpdate } from '../src/lib/useAutoUpdate';
import { WhatsNew } from '../src/components/WhatsNew';

installErrorReporting();

// Páginas abertas com ou sem login (o Facebook/Google e as lojas pedem o link da política de privacidade)
const PUBLIC = ['privacidade', 'termos'];

// Manda cada um pro lugar certo: sem login -> entrar; logado sem convite -> convite; senão -> abas.
// As telas do app só existem (Stack.Protected) pra quem já entrou com convite: o mapa nem monta antes disso.
function Gate() {
  const { loading, signedIn, profile, lastLogin, authNotice } = useSession();
  const segments = useSegments() as string[];
  const router = useRouter();
  const inside = signedIn && !!profile;
  const pathname = usePathname();
  useEffect(() => { setErrorScreen(pathname); }, [pathname]);
  // service worker (notificação com o app fechado, mapa e app sem internet); notificação tocada abre a tela
  useEffect(() => { registerServiceWorker((link) => router.push(link as never)); }, [router]);
  // saiu versão nova: recarrega sozinho num momento seguro e volta onde a pessoa estava
  useAutoUpdate(inside);
  // "visto por último" (painel de números do Adm Master)
  useEffect(() => { if (inside) db.rpc('mark_seen').then(() => {}); }, [inside]);
  // lembretes de manutenção do carro (óleo, bateria...): cria os avisos que faltam (só os do próprio usuário)
  useEffect(() => { if (inside) db.rpc('check_my_maintenance').then(() => {}); }, [inside]);

  // Ordem: convite (inicio) -> login com a conta que preferir (entrar) -> nome de usuário (convite) -> app
  useEffect(() => {
    if (loading || inside) return;
    if (PUBLIC.includes(segments[0])) return;
    const here = segments[0] === '(auth)' ? segments[1] : null;
    if (signedIn) {
      if (here !== 'convite') router.replace('/(auth)/convite');
    } else if (here !== 'inicio' && here !== 'entrar') {
      // já entrou neste aparelho antes (ou voltou do Google com problema): direto pra entrar; senão, começa pelo convite
      router.replace(lastLogin || authNotice ? '/(auth)/entrar' : '/(auth)/inicio');
    }
  }, [loading, inside, signedIn, segments, router, lastLogin, authNotice]);

  // acabou de entrar (login ou convite): sai das telas de entrada e vai pro mapa
  // (quem é novo passa antes pelo tutorial rápido: é obrigatório uma vez)
  const mustTutorial = inside && profile?.tutorial_done === false;
  useEffect(() => {
    if (loading || !inside) return;
    if (mustTutorial) { if (segments[0] !== 'tutorial') router.replace({ pathname: '/tutorial', params: { primeira: '1' } }); return; }
    if (segments[0] === '(auth)') router.replace('/');
  }, [loading, inside, mustTutorial, segments, router]);

  // membro que já tem conta e entrou com convite de outra equipe: entra nela sozinho
  useEffect(() => {
    if (!inside) return;
    loadPendingInvite().then(async (p) => {
      if (!p) return;
      await db.rpc('redeem_invite', { p_code: p.code, p_username: null });
      await clearPendingInvite();
    });
  }, [inside]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.neon} />
      </View>
    );
  }
  return (
    <>
    <WhatsNew enabled={inside && !mustTutorial} silent={!!mustTutorial} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!inside}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={inside}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="cena" />
        <Stack.Screen name="midia/[id]" />
        <Stack.Screen name="evento/[id]" />
        <Stack.Screen name="meu-qr" options={{ presentation: 'modal' }} />
        <Stack.Screen name="escanear" options={{ presentation: 'modal' }} />
        <Stack.Screen name="evento-novo" options={{ presentation: 'modal' }} />
        <Stack.Screen name="radar" options={{ presentation: 'modal' }} />
        <Stack.Screen name="camera-mapa" options={{ presentation: 'modal' }} />
        <Stack.Screen name="visibilidade" options={{ presentation: 'modal' }} />
        <Stack.Screen name="favoritos" options={{ presentation: 'modal' }} />
        <Stack.Screen name="destino" options={{ presentation: 'modal' }} />
        <Stack.Screen name="post/[id]" />
        <Stack.Screen name="perfil/[username]" />
        <Stack.Screen name="equipe/[id]" />
        <Stack.Screen name="tutorial" options={{ animation: 'fade', gestureEnabled: !mustTutorial }} />
        <Stack.Screen name="moderacao" />
        <Stack.Screen name="numeros" />
        <Stack.Screen name="comboio/[id]" />
        <Stack.Screen name="comboio-novo" options={{ presentation: 'modal' }} />
        <Stack.Screen name="sos-pedir" options={{ presentation: 'modal' }} />
        <Stack.Screen name="sos/[id]" />
        <Stack.Screen name="numeros-equipe" />
        <Stack.Screen name="jogos" />
        <Stack.Screen name="novidades" />
        <Stack.Screen name="jogo-arrancada" options={{ gestureEnabled: false }} />
        <Stack.Screen name="jogo-drift" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      {/* abertas com ou sem login; ficam por último pra o roteador nunca cair nelas sozinho ao entrar */}
      <Stack.Screen name="privacidade" />
      <Stack.Screen name="termos" />
    </Stack>
    </>
  );
}

// Se uma tela quebrar, mostra um aviso em vez de tela branca (e o erro vai pro Adm Master)
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { reportError(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Algo deu errado nessa tela</Text>
        <Text style={{ color: colors.textDim, textAlign: 'center', lineHeight: 20 }}>O erro já foi mandado pra gente consertar.</Text>
        <Pressable accessibilityRole="button" onPress={() => {
          this.setState({ failed: false });
          if (typeof window !== 'undefined' && window.location) window.location.assign('/');
        }} style={{ minHeight: 48, paddingHorizontal: 22, borderRadius: 14, backgroundColor: colors.neon, justifyContent: 'center' }}>
          <Text style={{ color: colors.ink, fontWeight: '800' }}>Voltar pro início</Text>
        </Pressable>
      </View>
    );
  }
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    'ChakraPetch-Bold': ChakraPetch_700Bold,
    'ShareTechMono-Regular': ShareTechMono_400Regular,
  });
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SessionProvider>
        <MapSettingsProvider>
          <NavigationProvider>
            <ErrorBoundary>
              <Gate />
            </ErrorBoundary>
          </NavigationProvider>
        </MapSettingsProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

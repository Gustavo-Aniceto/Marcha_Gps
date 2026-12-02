// Primeira tela: o convite vem antes de tudo. Confere o código (sem login) e só então
// leva pra entrar com a conta que a pessoa preferir (Google ou código no e-mail).
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Body, Button, ErrorText, Field } from '../../src/components/ui';
import { AuthHero, HERO_OVERLAP } from '../../src/components/AuthHero';
import { useSession } from '../../src/lib/session';
import { methodName } from '../../src/lib/loginForm.ts';
import { checkInvite, RoutingError } from '../../src/lib/routing';
import { formatInviteCode, inviteStatusText, loadPendingInvite, savePendingInvite } from '../../src/lib/pendingInvite';
import { missingInvite, partialInviteText } from '../../src/lib/pendingInviteText.ts';
import { NoInviteCard } from '../../src/components/NoInviteCard';
import { colors, corner, fonts } from '../../src/theme/tokens.ts';

export default function Inicio() {
  const router = useRouter();
  const { lastLogin } = useSession();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noInvite, setNoInvite] = useState(false); // tentou seguir sem código

  // veio do link do convite (marcha-gps.vercel.app/c/XXXX-XXXX): já preenche e confere
  const { codigo } = useLocalSearchParams<{ codigo?: string }>();
  const fromLink = useRef(false);
  // já tinha digitado antes (ex.: voltou do login): preenche
  useEffect(() => {
    if (codigo) {
      const c = formatInviteCode(String(codigo));
      if (c.length === 9) { setCode(c); fromLink.current = true; return; }
    }
    loadPendingInvite().then((p) => { if (p) setCode(p.code); });
  }, [codigo]);
  useEffect(() => { if (fromLink.current && code.length === 9) { fromLink.current = false; check(); } }, [code]);

  async function check() {
    setError(null);
    const partial = partialInviteText(code);
    if (partial) { setNoInvite(false); setError(partial); return; }
    if (missingInvite(code)) { setNoInvite(true); return; }
    setNoInvite(false); setBusy(true);
    let r;
    try {
      r = await checkInvite(code);
    } catch (e) {
      setBusy(false);
      const why = e instanceof RoutingError ? e.message : '';
      setError(why === 'muitas_tentativas' ? 'Muitas tentativas. Espera um minuto e tenta de novo.'
        : why === 'sem_internet' ? 'Sem conexão. Confere a internet e tenta de novo.'
        : 'Não deu pra conferir o convite agora. Tenta de novo em instantes.');
      return;
    }
    setBusy(false);
    if (r.status !== 'ok') { setError(inviteStatusText(r.status)); return; }
    await savePendingInvite({ code, kind: r.kind ?? 'app', crewName: r.crew_name });
    router.push('/(auth)/entrar');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <AuthHero />
        <View style={{ marginTop: -HERO_OVERLAP, paddingHorizontal: 20, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
          {/* quem já entrou neste aparelho: atalho grande pra entrar */}
          {lastLogin && (
            <Pressable onPress={() => router.push('/(auth)/entrar')} accessibilityRole="button"
                       style={({ pressed }) => [{ padding: 14, borderRadius: corner.card, borderWidth: 1, borderColor: 'rgba(201,238,98,0.5)',
                         backgroundColor: colors.panel, opacity: pressed ? 0.85 : 1, gap: 2 }]}>
              <Text style={{ color: colors.neon, fontSize: 15, fontWeight: '800' }}>Já sou membro · Entrar ›</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>Último acesso neste aparelho: {methodName(lastLogin.method)}</Text>
            </Pressable>
          )}

          <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', letterSpacing: -0.6, fontSize: 28 }}>Tem convite?</Text>
          <Body dim>
            Aqui só entra quem é convidado por alguém da cena. Recebeu o link do convite? Toque nele que o código já
            vem preenchido. Ou digite o código abaixo.
          </Body>

          <Field label="Código de convite" value={code} onChangeText={(t) => { setCode(formatInviteCode(t)); setError(null); setNoInvite(false); }}
                 autoCapitalize="characters" autoCorrect={false} placeholder="Ex.: 7B2E-4F9A" maxLength={9}
                 returnKeyType="go" onSubmitEditing={check} />
          <ErrorText>{error}</ErrorText>
          {noInvite && <NoInviteCard />}
          <Button title="Continuar" onPress={check} loading={busy} />

          {!lastLogin && (
            <Pressable onPress={() => router.push('/(auth)/entrar')} accessibilityRole="link"
                       style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 4 }}>
              <Text style={{ color: colors.textMuted, fontSize: 15 }}>Já é membro? <Text style={{ color: colors.holo, fontWeight: '700' }}>Entrar</Text></Text>
            </Pressable>
          )}
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
            Ao continuar você concorda com os{' '}
            <Text style={{ color: colors.holo }} accessibilityRole="link" onPress={() => router.push('/termos' as never)}>Termos de uso</Text>
            {' '}e a{' '}
            <Text style={{ color: colors.holo }} accessibilityRole="link" onPress={() => router.push('/privacidade' as never)}>Política de privacidade</Text>.
            {' '}Pra maiores de 18 anos.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

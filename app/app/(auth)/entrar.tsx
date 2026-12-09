// Entrar: Google ou código no e-mail (Neon Auth). Mostra como a pessoa entrou da última vez neste aparelho.
// Depois de entrar, o Gate do _layout leva pro convite (conta nova) ou pro mapa (quem já é membro).
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { AuthHero, HERO_OVERLAP } from '../../src/components/AuthHero';
import { InviteBadge } from '../../src/components/InviteBadge';
import { Icon } from '../../src/components/Icon';
import { useShakeOnTrue } from '../../src/components/ui';
import { authClient } from '../../src/lib/auth';
import { authErrorText } from '../../src/lib/authUrl.ts';
import { markLoginAttempt } from '../../src/lib/lastLogin';
import {
  cleanOtp, emailProblem, maskEmail, methodName, resendWait, sinceText, suggestEmail, type LoginMethod,
} from '../../src/lib/loginForm.ts';
import { useSession } from '../../src/lib/session';
import { colors, corner, fonts } from '../../src/theme/tokens.ts';

type Step = 'email' | 'codigo';
type Busy = 'google' | 'email' | 'codigo' | 'reenviar' | null;

export default function Entrar() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { refreshAuth, lastLogin, authNotice, clearAuthNotice } = useSession();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(lastLogin?.method === 'email' && lastLogin.email ? lastLogin.email : '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailFocus, setEmailFocus] = useState(false);
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const codeInput = useRef<TextInput>(null);
  const cleanEmail = email.trim().toLowerCase();
  const problem = emailProblem(email);
  const suggestion = suggestEmail(email);
  const wait = resendWait(sentAt, now);

  // contador do "mandar outro código"
  useEffect(() => {
    if (!sentAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentAt]);

  // o aviso da volta do Google vira o erro da tela
  useEffect(() => {
    if (!authNotice) return;
    setError(authNotice); clearAuthNotice();
    // tira o ?error=... do endereço (senão, recarregando, o aviso volta); depois do roteador montar a tela
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      setTimeout(() => {
        const u = new URL(window.location.href);
        ['error', 'error_description', 'neon_auth_session_verifier'].forEach((k) => u.searchParams.delete(k));
        window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
      }, 50);
    }
  }, [authNotice, clearAuthNotice]);

  async function google() {
    setBusy('google'); setError(null);
    try {
      await markLoginAttempt('google');
      // vai pro Google e volta pro app; na volta o SDK troca o código pela sessão sozinho
      const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
      const r = await authClient.signIn.social({
        provider: 'google',
        callbackURL: origin ? `${origin}/` : undefined,
        errorCallbackURL: origin ? `${origin}/entrar` : undefined,
      });
      if (r?.error) throw r.error;
      // continua "carregando" até o navegador sair pra página do Google
    } catch (e) {
      setError(authErrorText(e)); setBusy(null);
    }
  }

  async function sendCode(again = false) {
    setEmailTouched(true);
    if (problem) { setError(null); return; }
    if (again && wait > 0) return;
    setBusy(again ? 'reenviar' : 'email'); setError(null);
    try {
      const r = await authClient.emailOtp.sendVerificationOtp({ email: cleanEmail, type: 'sign-in' });
      if (r?.error) throw r.error;
      await markLoginAttempt('email', cleanEmail);
      setCode(''); setStep('codigo'); setSentAt(Date.now()); setNow(Date.now());
      setTimeout(() => codeInput.current?.focus(), 150);
    } catch (e) {
      setError(authErrorText(e));
    } finally { setBusy(null); }
  }

  async function enter(value = code) {
    const otp = cleanOtp(value);
    if (otp.length < 6) { setError('O código tem 6 números.'); return; }
    setBusy('codigo'); setError(null);
    try {
      const r = await authClient.signIn.emailOtp({ email: cleanEmail, otp });
      if (r?.error) throw r.error;
      await refreshAuth(); // o Gate leva pro próximo passo
    } catch (e) {
      setError(authErrorText(e)); setBusy(null); setCode('');
      codeInput.current?.focus();
    }
  }

  function onCode(v: string) {
    const c = cleanOtp(v);
    setCode(c); setError(null);
    if (c.length === 6 && !busy) enter(c); // completou (digitando ou colando): já entra
  }

  const last = lastLogin;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 + insets.bottom }}>
        <AuthHero />

        <View style={{ marginTop: -HERO_OVERLAP, paddingHorizontal: 20, gap: 16, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
          {step === 'email' ? (
            <>
              <View style={{ gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 28, letterSpacing: -0.6 }}>
                  {last ? 'Bem-vindo de volta' : 'Entrar'}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 14 }}>Sem senha: entra com o Google ou com um código no e-mail.</Text>
              </View>

              {last && <LastAccess method={last.method} email={last.email} at={last.at} />}

              <ProviderButton method="google" last={last?.method === 'google'} loading={busy === 'google'} disabled={!!busy}
                              onPress={google} />

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
                <Text style={{ color: colors.textMuted, fontSize: 13 }}>ou receba um código no e-mail</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
              </View>

              <View style={{ gap: 6 }}>
                <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>E-mail</Text>
                <TextInput value={email} placeholder="voce@email.com" placeholderTextColor={colors.textMuted}
                           onChangeText={(v) => { setEmail(v.replace(/\s/g, '')); setError(null); }}
                           onFocus={() => setEmailFocus(true)} onBlur={() => { setEmailFocus(false); setEmailTouched(!!email); }}
                           autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email"
                           textContentType="emailAddress" inputMode="email" returnKeyType="send" onSubmitEditing={() => sendCode()}
                           accessibilityLabel="E-mail" aria-invalid={emailTouched && !!problem}
                           style={{ minHeight: 52, borderRadius: corner.field, borderWidth: 1, paddingHorizontal: 14, fontSize: 16,
                                    color: colors.text, backgroundColor: colors.panelAlt,
                                    borderColor: emailTouched && problem ? colors.danger : emailFocus ? colors.neon : colors.line,
                                    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : null) }} />
                {emailTouched && problem && <Text style={{ color: colors.danger, fontSize: 13 }}>{problem}</Text>}
                {suggestion && !problem && (
                  <Pressable onPress={() => setEmail(suggestion)} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center' }}>
                    <Text style={{ color: colors.textDim, fontSize: 13 }}>
                      Você quis dizer <Text style={{ color: colors.neon, fontWeight: '700' }}>{suggestion}</Text>? Toque pra usar.
                    </Text>
                  </Pressable>
                )}
              </View>
              <ProviderButton method="email" last={last?.method === 'email'} loading={busy === 'email'}
                              disabled={!!busy || !email.trim()} onPress={() => sendCode()} />
            </>
          ) : (
            <>
              <View style={{ gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 28, letterSpacing: -0.6 }}>
                  Confere seu e-mail
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 14, lineHeight: 20 }}>
                  Mandamos um código de 6 números pra <Text style={{ color: colors.text, fontWeight: '700' }}>{cleanEmail}</Text>.
                  {' '}Não chegou? Olha no spam (vem de auth@mail.myneon.app).
                </Text>
              </View>

              <OtpBoxes value={code} onChange={onCode} inputRef={codeInput} disabled={busy === 'codigo'} hasError={!!error} />

              <Pressable onPress={() => enter()} disabled={!!busy || code.length < 6} accessibilityRole="button"
                         style={({ pressed }) => [{ minHeight: 52, borderRadius: corner.field, backgroundColor: colors.neon,
                           alignItems: 'center', justifyContent: 'center', opacity: !!busy || code.length < 6 ? 0.45 : pressed ? 0.8 : 1 }]}>
                <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 15 }}>{busy === 'codigo' ? 'Entrando…' : 'Entrar'}</Text>
              </Pressable>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Pressable onPress={() => { setStep('email'); setError(null); setCode(''); }} disabled={!!busy}
                           accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ color: colors.holo, fontSize: 14 }}>‹ Trocar e-mail</Text>
                </Pressable>
                <Pressable onPress={() => sendCode(true)} disabled={!!busy || wait > 0} accessibilityRole="button"
                           style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ color: wait > 0 ? colors.textMuted : colors.holo, fontSize: 14 }}>
                    {busy === 'reenviar' ? 'Mandando…' : wait > 0 ? `Mandar outro em ${wait}s` : 'Mandar outro código'}
                  </Text>
                </Pressable>
              </View>
            </>
          )}

          {error && (
            <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12,
                    borderRadius: corner.field, borderWidth: 1, borderColor: 'rgba(255,90,90,0.45)', backgroundColor: 'rgba(255,90,90,0.08)' }}>
              <Icon name="alert" size={18} color={colors.danger} />
              <Text style={{ flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 }}>{error}</Text>
            </View>
          )}

          <InviteBadge />

          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center', lineHeight: 18 }}>
            Ao entrar você concorda com os{' '}
            <Text style={{ color: colors.holo }} accessibilityRole="link" onPress={() => router.push('/termos' as never)}>Termos de uso</Text>
            {' '}e a{' '}
            <Text style={{ color: colors.holo }} accessibilityRole="link" onPress={() => router.push('/privacidade' as never)}>Política de privacidade</Text>.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** Cartão "Último acesso: Google · g••••o@gmail.com · ontem". */
function LastAccess({ method, email, at }: { method: LoginMethod; email: string | null; at: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: corner.card,
                   borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel }}
          accessibilityLabel={`Último acesso neste aparelho: ${methodName(method)}${email ? `, ${maskEmail(email)}` : ''}, ${sinceText(at, Date.now())}`}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center',
                     borderWidth: 1, borderColor: colors.line }}>
        {method === 'google' ? <GoogleG size={20} /> : <Icon name="mail" size={20} color={colors.neon} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>ÚLTIMO ACESSO NESTE APARELHO</Text>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
          {methodName(method)}{email ? <Text style={{ color: colors.textDim, fontWeight: '400' }}> · {maskEmail(email)}</Text> : null}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{sinceText(at, Date.now())}</Text>
      </View>
    </View>
  );
}

/** Botão do Google (branco, com o "G") ou do e-mail (verde). "Último usado" no que a pessoa usou da última vez. */
function ProviderButton({ method, last, loading, disabled, onPress }:
  { method: LoginMethod; last: boolean; loading: boolean; disabled: boolean; onPress: () => void }) {
  const g = method === 'google';
  const label = g ? (loading ? 'Abrindo o Google…' : 'Continuar com Google') : (loading ? 'Mandando código…' : 'Receber código no e-mail');
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={label + (last ? ' (último usado)' : '')}
               style={({ pressed }) => [{
                 minHeight: 54, borderRadius: corner.field, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
                 paddingHorizontal: 16, backgroundColor: g ? '#FFFFFF' : colors.neon,
                 borderWidth: last ? 2 : 0, borderColor: last ? colors.neon : 'transparent',
                 opacity: disabled && !loading ? 0.45 : pressed ? 0.85 : 1,
               }]}>
      {g ? <GoogleG size={20} /> : <Icon name="mail" size={20} color={colors.ink} />}
      <Text style={{ color: g ? '#1F1F1F' : colors.ink, fontWeight: '700', fontSize: 15 }}>{label}</Text>
      {last && (
        <View style={{ position: 'absolute', top: -10, right: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10,
                       backgroundColor: colors.neon, borderWidth: 1, borderColor: colors.bg }}>
          <Text style={{ color: colors.ink, fontSize: 11, fontWeight: '800' }}>Último usado</Text>
        </View>
      )}
    </Pressable>
  );
}

/** As 6 casinhas do código. Um campo só por baixo (aceita colar e o preenchimento automático do celular). */
function OtpBoxes({ value, onChange, inputRef, disabled, hasError }:
  { value: string; onChange: (v: string) => void; inputRef: React.RefObject<TextInput | null>; disabled: boolean; hasError: boolean }) {
  const [focused, setFocused] = useState(true);
  const shakeStyle = useShakeOnTrue(hasError);
  return (
    <Animated.View style={shakeStyle}>
    <Pressable onPress={() => inputRef.current?.focus()} accessibilityRole="none" style={{ position: 'relative' }}>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && i === Math.min(value.length, 5);
          return (
            <View key={i} style={{ flex: 1, aspectRatio: 0.82, maxHeight: 66, borderRadius: 14, borderWidth: active ? 2 : 1,
                                   borderColor: hasError ? colors.danger : active ? colors.neon : colors.line,
                                   backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.text, fontSize: 26, fontWeight: '700', fontFamily: fonts.mono }}>{value[i] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput ref={inputRef} value={value} onChangeText={onChange} editable={!disabled}
                 keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode"
                 maxLength={12} autoFocus caretHidden accessibilityLabel="Código de 6 números"
                 onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                 style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.011, color: 'transparent', fontSize: 16 }} />
    </Pressable>
    </Animated.View>
  );
}

/** "G" do Google nas cores oficiais (só no botão de entrar com Google, como o Google pede). */
function GoogleG({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityElementsHidden>
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

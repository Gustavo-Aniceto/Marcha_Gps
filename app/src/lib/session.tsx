// Sessão: login pelo Neon Auth + perfil no banco (Neon).
// Logado mas sem perfil = ainda não entrou com convite (ou é conta antiga do Clerk: aí reconecta pelo e-mail).
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authClient, lookupUser, sessionToken, type AuthUser } from './auth';
import { db, setTokenGetter, type Profile } from './db';
import { clearLoginAttempt, confirmLogin, loadLastLogin, pendingLoginAttempt } from './lastLogin';
import { googleReturnText, type LastLogin } from './loginForm.ts';

interface SessionState {
  loading: boolean;
  signedIn: boolean;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  /** Como entrou da última vez neste aparelho (pra tela de entrar mostrar). */
  lastLogin: LastLogin | null;
  /** Aviso pra tela de entrar (ex.: o login com o Google não terminou). */
  authNotice: string | null;
  clearAuthNotice: () => void;
  /** Relê quem está logado (depois de entrar com o código ou voltar do Google). */
  refreshAuth: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionState | null>(null);

// Todo pedido ao banco leva o token do login (o token já traz "role": "authenticated").
setTokenGetter(sessionToken);

// Volta do Google: o endereço chega com ?neon_auth_session_verifier=... (ou ?error=... se deu errado).
// Guardado logo ao abrir, antes de qualquer coisa mexer no endereço.
const RETURN_PARAMS = ['neon_auth_session_verifier', 'error', 'error_description'];
const initialSearch = typeof window !== 'undefined' && window.location ? window.location.search : '';
const initialParams = new URLSearchParams(initialSearch);
const cameBackFromGoogle = initialParams.has('neon_auth_session_verifier') || initialParams.has('error');

/** Tira do endereço o que veio da volta do Google (não fica na barra nem no histórico). */
function cleanReturnUrl() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const u = new URL(window.location.href);
  let changed = false;
  for (const p of RETURN_PARAMS) if (u.searchParams.has(p)) { u.searchParams.delete(p); changed = true; }
  if (changed) window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash);
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [lastLogin, setLastLogin] = useState<LastLogin | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const firstCheck = useRef(true);

  const refreshAuth = useCallback(async () => {
    const isFirst = firstCheck.current;
    firstCheck.current = false;
    let r = await lookupUser();
    // a consulta pode falhar na hora (rede, servidor ocupado, publicação nova no ar): tenta de novo antes de decidir
    for (let i = 0; i < 2 && r.failed; i++) { await new Promise((res) => setTimeout(res, 700)); r = await lookupUser(); }
    // voltando do Google a troca do código pela sessão às vezes demora um pouco: tenta mais uma vez
    if (!r.user && isFirst && cameBackFromGoogle && !initialParams.has('error')) {
      await new Promise((res) => setTimeout(res, 900));
      r = await lookupUser();
    }
    const u = r.user;
    const pending = await pendingLoginAttempt();
    if (u && pending) {
      setLastLogin(await confirmLogin(u.email));
    } else {
      if (isFirst) setLastLogin(await loadLastLogin());
      if (!u && isFirst && cameBackFromGoogle) {
        setAuthNotice(googleReturnText({ error: initialParams.get('error'), failedExchange: true }));
        await clearLoginAttempt();
      }
    }
    if (isFirst) cleanReturnUrl();
    // não deu pra saber (falhou 3 vezes): quem já estava logado continua logado, em vez de ser jogado pra tela de entrar
    setUser((old) => (r.failed && old ? old : old?.id === u?.id && old?.email === u?.email ? old : u));
    setAuthLoaded(true);
  }, []);

  // ao abrir (inclusive voltando do Google: o SDK troca o código da volta pela sessão) e ao voltar pro app
  useEffect(() => {
    refreshAuth();
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const onFocus = () => { refreshAuth(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshAuth]);

  const loadProfile = useCallback(async () => {
    if (!user) { setProfile(null); setProfileLoaded(true); return; }
    // o próprio perfil vem por função: a tabela só mostra nome e id dos outros
    let { data } = await db.rpc('my_profile').maybeSingle();
    if (!data) {
      // conta antiga (login do Clerk): mesmo e-mail verificado = mesma pessoa, traz perfil, carro e equipe
      const { data: claim } = await db.rpc('claim_legacy_account');
      if (claim === 'recuperada') ({ data } = await db.rpc('my_profile').maybeSingle());
    }
    setProfile((data as Profile | null) ?? null);
    setProfileLoaded(true);
  }, [user]);

  useEffect(() => {
    if (!authLoaded) return;
    setProfileLoaded(false);
    loadProfile();
  }, [authLoaded, loadProfile]);

  const value: SessionState = {
    loading: !authLoaded || !profileLoaded,
    signedIn: !!user,
    userId: user?.id ?? null,
    email: user?.email ?? null,
    profile,
    lastLogin,
    authNotice,
    clearAuthNotice: () => setAuthNotice(null),
    refreshAuth,
    refreshProfile: loadProfile,
    signOut: async () => {
      try { await authClient.signOut(); } catch { /* sem rede: sai do mesmo jeito aqui */ }
      setProfile(null);
      setUser(null);
      setLastLogin(await loadLastLogin()); // a tela de entrar mostra "último acesso"
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession fora do SessionProvider');
  return v;
}

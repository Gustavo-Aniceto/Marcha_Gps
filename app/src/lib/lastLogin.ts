// "Último acesso" na tela de entrar: como a pessoa entrou da última vez neste aparelho (Google ou código no e-mail).
// Guardado só no aparelho. O Google sai do app e volta, então o jeito escolhido fica "pendente" até a sessão aparecer.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseLastLogin, type LastLogin, type LoginMethod } from './loginForm.ts';

const KEY = 'marcha.login.ultimo';
const PENDING = 'marcha.login.tentando';
const PENDING_MAX_MS = 20 * 60_000; // ida e volta do Google

export async function loadLastLogin(): Promise<LastLogin | null> {
  try { return parseLastLogin(await AsyncStorage.getItem(KEY)); } catch { return null; }
}

/** Antes de ir pro Google / mandar o código. */
export async function markLoginAttempt(method: LoginMethod, email: string | null = null) {
  try { await AsyncStorage.setItem(PENDING, JSON.stringify({ method, email, at: Date.now() })); } catch { /* sem espaço: tudo bem */ }
}

/** Tentativa de login em andamento (ex.: acabou de voltar do Google). */
export async function pendingLoginAttempt(): Promise<LastLogin | null> {
  try {
    const p = parseLastLogin(await AsyncStorage.getItem(PENDING));
    return p && Date.now() - p.at < PENDING_MAX_MS ? p : null;
  } catch { return null; }
}

/** A sessão apareceu: grava como entrou (a tentativa pendente diz o jeito; sem ela, mantém o que já tinha). */
export async function confirmLogin(email: string | null): Promise<LastLogin | null> {
  try {
    const pending = await pendingLoginAttempt();
    const prev = await loadLastLogin();
    const method = pending?.method ?? prev?.method;
    if (!method) return prev;
    const next: LastLogin = { method, email: email ?? pending?.email ?? prev?.email ?? null, at: Date.now() };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    await AsyncStorage.removeItem(PENDING);
    return next;
  } catch { return null; }
}

export async function clearLoginAttempt() {
  try { await AsyncStorage.removeItem(PENDING); } catch { /* nada */ }
}

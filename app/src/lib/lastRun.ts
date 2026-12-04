// Última puxada da arrancada, guardada só no aparelho: vira o carrinho fantasma da próxima corrida.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = (game: string) => `marcha.jogo.ultima.${game}`;

export async function loadLastRun(game: string): Promise<number | null> {
  try {
    const n = Number(await AsyncStorage.getItem(KEY(game)));
    return Number.isFinite(n) && n >= 5000 && n <= 120000 ? Math.round(n) : null;
  } catch { return null; }
}

export async function saveLastRun(game: string, ms: number) {
  try { await AsyncStorage.setItem(KEY(game), String(Math.round(ms))); } catch { /* sem espaço: tudo bem */ }
}

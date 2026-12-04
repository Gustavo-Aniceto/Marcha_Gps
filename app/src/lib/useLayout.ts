// Desenho de pista escolhido em cada jogo (guardado só no aparelho).
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DB_LAYOUTS, type BaseGame } from './gameLayouts.ts';

export function useLayout(game: BaseGame): { layoutId: string; setLayoutId: (id: string) => void } {
  const [id, setId] = useState('padrao');
  const key = `marcha.jogo.desenho.${game}`;
  useEffect(() => { AsyncStorage.getItem(key).then((v) => { if (v === 'padrao' || (v && DB_LAYOUTS[game].includes(v))) setId(v); }).catch(() => {}); }, [key, game]);
  const set = useCallback((v: string) => { setId(v); AsyncStorage.setItem(key, v).catch(() => {}); }, [key]);
  return { layoutId: id, setLayoutId: set };
}

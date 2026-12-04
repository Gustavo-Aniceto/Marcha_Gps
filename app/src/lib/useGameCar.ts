// Carro ativo da pessoa pros minijogos: aparência (garagem) e potência (ficha, em cv; fica só com a pessoa).
// Sem cv na ficha, a tela pergunta e já grava na ficha.
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from './db';
import { useSession } from './session';
import { HP_DEFAULT, HP_MAX, HP_MIN, clampHp } from './dragRace.ts';

const OVERRIDE_KEY = (carId: string) => `marcha.jogo.cv.${carId}`;

export interface GameCar {
  id: string; name: string;
  color: string | null; body_type: string | null; tint: string | null; spoiler: boolean | null;
  hp: number | null; // da ficha (null = ainda não informou)
}

export function useGameCar() {
  const { profile } = useSession();
  const [car, setCar] = useState<GameCar | null>(null);
  const [loading, setLoading] = useState(true);
  /** true quando a pessoa escolheu jogar sem informar os cv */
  const [skipHp, setSkipHp] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data: c } = await db.from('cars').select('id, make, model, color, body_type, tint, spoiler').eq('owner_id', profile.id).eq('is_active', true).maybeSingle();
    if (!c) { setCar(null); setLoading(false); return; }
    const { data: sh } = await db.from('car_sheets').select('power_hp').eq('car_id', c.id).maybeSingle();
    setCar({ id: c.id, name: [c.make, c.model].filter(Boolean).join(' ') || 'Seu carro', color: c.color, body_type: c.body_type, tint: c.tint, spoiler: c.spoiler,
             hp: (sh as { power_hp: number | null } | null)?.power_hp ?? null });
    setLoading(false);
  }, [profile]);
  useEffect(() => { load(); }, [load]);

  /** Potência ajustada só pro jogo (não mexe na ficha): serve pra testar "e se eu tivesse mais cv?". Fica no aparelho, por carro. */
  const [override, setOverride] = useState<number | null>(null);
  useEffect(() => {
    if (!car) { setOverride(null); return; }
    AsyncStorage.getItem(OVERRIDE_KEY(car.id)).then((v) => { const n = Number(v); setOverride(v && Number.isFinite(n) && n >= HP_MIN && n <= HP_MAX ? Math.round(n) : null); }).catch(() => {});
  }, [car?.id]);
  const setHpOverride = useCallback((n: number | null) => {
    if (!car) return;
    const v = n == null ? null : Math.min(HP_MAX, Math.max(HP_MIN, Math.round(n)));
    setOverride(v);
    if (v == null) AsyncStorage.removeItem(OVERRIDE_KEY(car.id)).catch(() => {});
    else AsyncStorage.setItem(OVERRIDE_KEY(car.id), String(v)).catch(() => {});
  }, [car]);

  /** Grava os cv na ficha (só o campo de potência) e passa a usar. */
  const saveHp = useCallback(async (hp: number): Promise<string | null> => {
    if (!profile || !car) return 'Sem carro.';
    if (!Number.isFinite(hp) || hp < 10 || hp > 3000) return 'Potência: de 10 a 3000 cv.';
    const { error } = await db.from('car_sheets').upsert({ car_id: car.id, owner_id: profile.id, power_hp: Math.round(hp) }, { onConflict: 'car_id' });
    if (error) return 'Não consegui salvar agora. Tente de novo.';
    setCar({ ...car, hp: Math.round(hp) });
    return null;
  }, [profile, car]);

  const needsHp = !!car && car.hp == null && !skipHp;
  const hp = clampHp(override ?? car?.hp ?? HP_DEFAULT);
  const baseHp = clampHp(car?.hp ?? HP_DEFAULT);
  return { car, loading, hp, baseHp, adjusted: override != null && override !== baseHp, needsHp, skip: () => setSkipHp(true), saveHp, setHpOverride };
}

// Pista escolhida nos minijogos (guardada só no aparelho).
import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_TRACK, trackById, type TrackId, type TrackTheme } from './gameTracks.ts';

const KEY = 'marcha.jogo.pista';

export function useTrack(): { track: TrackTheme; setTrack: (id: TrackId) => void } {
  const [id, setId] = useState<TrackId>(DEFAULT_TRACK);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v) setId(trackById(v).id); }).catch(() => {}); }, []);
  const setTrack = useCallback((t: TrackId) => { setId(t); AsyncStorage.setItem(KEY, t).catch(() => {}); }, []);
  return { track: trackById(id), setTrack };
}

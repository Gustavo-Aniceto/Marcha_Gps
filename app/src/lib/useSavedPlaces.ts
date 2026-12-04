// Lugares favoritos / checkpoints da pessoa (tabela saved_places, só dela). Carrega, salva, troca tipo e apaga.
import { useCallback, useEffect, useState } from 'react';
import { db } from './db';
import { useSession } from './session';
import { friendlyError } from './errors.ts';
import { cleanName, type SavedKind, type SavedPlace } from './savedPlaces.ts';

const COLS = 'id, name, detail, lat, lon, kind, created_at';

export function useSavedPlaces() {
  const { profile } = useSession();
  const [items, setItems] = useState<SavedPlace[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!profile) return;
    const { data } = await db.from('saved_places').select(COLS).order('created_at', { ascending: false }).limit(100);
    setItems((data ?? []) as SavedPlace[]);
    setLoaded(true);
  }, [profile]);

  useEffect(() => { reload(); }, [reload]);

  /** Devolve o texto do erro (ou null se deu certo). */
  const save = useCallback(async (p: { name: string; detail?: string | null; lat: number; lon: number }, kind: SavedKind) => {
    if (!profile) return 'Entre na sua conta pra salvar.';
    const name = cleanName(p.name);
    if (!name) return 'Dê um nome pro lugar.';
    const { error } = await db.from('saved_places').insert({
      owner_id: profile.id, name, detail: p.detail ? p.detail.slice(0, 160) : null, lat: p.lat, lon: p.lon, kind,
    });
    if (error) return friendlyError(error);
    await reload();
    return null;
  }, [profile, reload]);

  const update = useCallback(async (id: string, patch: { name?: string; kind?: SavedKind }) => {
    const body: Record<string, string> = {};
    if (patch.name !== undefined) { const n = cleanName(patch.name); if (!n) return 'Dê um nome pro lugar.'; body.name = n; }
    if (patch.kind) body.kind = patch.kind;
    const { error } = await db.from('saved_places').update(body).eq('id', id);
    if (error) return friendlyError(error);
    await reload();
    return null;
  }, [reload]);

  const remove = useCallback(async (id: string) => {
    const { error } = await db.from('saved_places').delete().eq('id', id);
    if (error) return friendlyError(error);
    await reload();
    return null;
  }, [reload]);

  return { items, loaded, reload, save, update, remove };
}

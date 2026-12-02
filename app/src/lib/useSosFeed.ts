// Pedidos de ajuda (SOS) abertos que eu vejo: o meu e os das minhas equipes. Atualiza a cada 30 s.
// Enquanto o MEU pedido está aberto, a posição vai de novo (a cada minuto, se mexeu), pra equipe achar.
import { useEffect, useRef, useState } from 'react';
import { db } from './db';
import { haversineM } from './geo.ts';
import { shouldRefreshSos } from './sos.ts';

export interface SosItem {
  id: string; username: string; avatar_key: string | null; kind: string; message: string | null;
  lat: number; lon: number; created_at: string; updated_at: string; mine: boolean; responders: number; i_am_going: boolean; going: string[];
}

export function useSosFeed(enabled: boolean, position: { lat: number; lon: number } | null) {
  const [items, setItems] = useState<SosItem[]>([]);
  useEffect(() => {
    if (!enabled) { setItems([]); return; }
    let alive = true;
    const load = () => db.rpc('sos_feed').then(({ data, error }) => { if (alive && !error) setItems((data ?? []) as SosItem[]); });
    load();
    const t = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, [enabled]);

  const mine = items.find((s) => s.mine) ?? null;
  const sent = useRef<{ lat: number; lon: number; at: number } | null>(null);
  useEffect(() => {
    if (!mine || !position) { sent.current = null; return; }
    if (!sent.current) sent.current = { lat: mine.lat, lon: mine.lon, at: new Date(mine.updated_at).getTime() };
    const d = haversineM(sent.current.lat, sent.current.lon, position.lat, position.lon);
    if (!shouldRefreshSos(sent.current, position, Date.now(), d)) return;
    sent.current = { lat: position.lat, lon: position.lon, at: Date.now() };
    db.rpc('send_sos', { p_kind: mine.kind, p_lat: position.lat, p_lon: position.lon, p_message: null }).then(() => {});
  }, [mine?.id, position?.lat, position?.lon]);

  return { items, mine, others: items.filter((s) => !s.mine) };
}

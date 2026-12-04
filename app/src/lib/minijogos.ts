// Dados dos minijogos: manda o resultado e lê o ranking (tudo validado e limitado no banco).
import { db } from './db';
import { friendlyError } from './errors.ts';

export type GameId = 'arrancada' | 'drift';
export type Scope = 'equipe' | 'geral';
export interface BoardRow { rank_pos: number; user_id: string; username: string; display_name: string | null; best: number; is_me: boolean }
export interface CrewRow { rank_pos: number; crew_id: string; name: string; color: string | null; best: number; players: number; is_mine: boolean }
export interface Submitted { best: number | null; is_best: boolean; plays: number | null }

export async function submitScore(game: GameId, score: number): Promise<{ ok: true; r: Submitted } | { ok: false; error: string }> {
  const { data, error } = await db.rpc('submit_game_score', { p_game: game, p_score: Math.round(score) });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, r: data as Submitted };
}

export async function fetchBoard(game: GameId, scope: Scope): Promise<{ rows: BoardRow[]; error?: string }> {
  const { data, error } = await db.rpc('game_leaderboard', { p_game: game, p_scope: scope });
  if (error) return { rows: [], error: friendlyError(error) };
  return { rows: ((data ?? []) as BoardRow[]).map((r) => ({ ...r, rank_pos: Number(r.rank_pos) })) };
}

export async function fetchCrewBoard(game: GameId): Promise<{ rows: CrewRow[]; error?: string }> {
  const { data, error } = await db.rpc('game_crew_leaderboard', { p_game: game });
  if (error) return { rows: [], error: friendlyError(error) };
  return { rows: ((data ?? []) as CrewRow[]).map((r) => ({ ...r, rank_pos: Number(r.rank_pos), players: Number(r.players) })) };
}

/** Meu melhor em cada jogo (tabela game_best, leitura só do dono). */
export async function fetchMyBest(): Promise<Partial<Record<GameId, number>>> {
  const { data } = await db.from('game_best').select('game,best');
  const out: Partial<Record<GameId, number>> = {};
  for (const r of (data ?? []) as { game: GameId; best: number }[]) out[r.game] = r.best;
  return out;
}

export const GAME_INFO: Record<GameId, { title: string; sub: string; unit: (n: number) => string; route: string }> = {
  arrancada: { title: 'Arrancada', sub: '¼ de milha: reação no sinal e troca de marcha na hora certa',
               unit: (n) => `${(n / 1000).toFixed(3).replace('.', ',')} s`, route: '/jogo-arrancada' },
  drift: { title: 'Drift', sub: '60 segundos na arena: quanto mais ângulo e mais seguido, mais pontos',
           unit: (n) => `${n.toLocaleString('pt-BR')} pts`, route: '/jogo-drift' },
};

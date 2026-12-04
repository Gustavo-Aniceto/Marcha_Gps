-- Ranking das EQUIPES nos minijogos: a melhor marca entre os membros verificados de cada equipe.
create or replace function public.game_crew_leaderboard(p_game text)
returns table(rank_pos bigint, crew_id uuid, name text, color text, best integer, players bigint, is_mine boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_uid text := public.require_profile();
begin
  if p_game not in ('arrancada', 'drift') then raise exception 'jogo_invalido'; end if;
  return query
  with per as (
    select cm.crew_id, g.best
      from public.game_best g
      join public.crew_members cm on cm.user_id = g.owner_id and cm.status = 'verified'
     where g.game = p_game
       and not exists (select 1 from public.user_blocks b
                        where (b.blocker_id = v_uid and b.blocked_id = g.owner_id)
                           or (b.blocker_id = g.owner_id and b.blocked_id = v_uid))
  ), agg as (
    select per.crew_id as cid, (case when p_game = 'arrancada' then min(per.best) else max(per.best) end)::integer as b, count(*) as n
      from per group by per.crew_id
  )
  select rank() over (order by case when p_game = 'arrancada' then a.b else -a.b end),
         c.id, c.name, c.color, a.b, a.n,
         exists (select 1 from public.crew_members m where m.crew_id = c.id and m.user_id = v_uid and m.status = 'verified')
    from agg a join public.crews c on c.id = a.cid
   where c.status = 'active'
   order by 1, c.name
   limit 30;
end $$;
revoke all on function public.game_crew_leaderboard(text) from public, anonymous;
grant execute on function public.game_crew_leaderboard(text) to authenticated;

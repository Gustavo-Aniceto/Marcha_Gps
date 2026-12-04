-- Desenhos de pista nos minijogos: cada desenho tem o seu ranking. A chave do jogo é `jogo` (padrão) ou `jogo:desenho`.
-- Desenhos aceitos: arrancada → oitava (1/8 de milha), meia (1/2 milha); drift → oito, slalom, rosca, trevo.
create or replace function public.game_valid(p_game text) returns boolean
language sql immutable set search_path = public as $$
  select p_game in ('arrancada', 'drift',
                    'arrancada:oitava', 'arrancada:meia',
                    'drift:oito', 'drift:slalom', 'drift:rosca', 'drift:trevo');
$$;

alter table public.game_best drop constraint if exists game_best_game_check;
alter table public.game_best add constraint game_best_game_check check (public.game_valid(game));

create or replace function public.submit_game_score(p_game text, p_score integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid text := public.require_profile();
  v_old integer;
  v_best integer;
  v_is_best boolean;
  v_plays integer;
  v_base text := split_part(p_game, ':', 1);
  v_min integer; v_max integer;
begin
  if not public.game_valid(p_game) then raise exception 'jogo_invalido'; end if;
  if v_base = 'arrancada' then
    -- limites de tempo (ms) por distância: o melhor possível (1000 cv, tudo perfeito) é ~8,7 s / ~6,2 s / ~13,3 s
    if p_game = 'arrancada:oitava' then v_min := 5000; v_max := 60000;
    elsif p_game = 'arrancada:meia' then v_min := 11000; v_max := 120000;
    else v_min := 8000; v_max := 60000; end if;
    if p_score is null or p_score < v_min or p_score > v_max then raise exception 'pontuacao_invalida'; end if;
  else
    if p_score is null or p_score < 0 or p_score > 200000 then raise exception 'pontuacao_invalida'; end if;
  end if;
  delete from public.game_runs where owner_id = v_uid and created_at < now() - interval '2 days';
  insert into public.game_runs (owner_id, game, score) values (v_uid, p_game, p_score);
  select best into v_old from public.game_best where owner_id = v_uid and game = p_game;
  v_is_best := p_score > 0 and (v_old is null or (v_base = 'arrancada' and p_score < v_old) or (v_base = 'drift' and p_score > v_old));
  if p_score = 0 then
    return jsonb_build_object('best', v_old, 'is_best', false, 'plays', (select plays from public.game_best where owner_id = v_uid and game = p_game));
  end if;
  insert into public.game_best (owner_id, game, best) values (v_uid, p_game, p_score)
  on conflict (owner_id, game) do update
    set best = case when v_is_best then excluded.best else public.game_best.best end,
        plays = public.game_best.plays + 1,
        updated_at = case when v_is_best then now() else public.game_best.updated_at end
  returning best, plays into v_best, v_plays;
  return jsonb_build_object('best', v_best, 'is_best', v_is_best, 'plays', v_plays);
end $$;
revoke execute on function public.submit_game_score(text, integer) from public, anonymous;
grant execute on function public.submit_game_score(text, integer) to authenticated;

create or replace function public.game_leaderboard(p_game text, p_scope text default 'equipe')
returns table(rank_pos bigint, user_id text, username text, display_name text, best integer, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_uid text := public.require_profile();
begin
  if not public.game_valid(p_game) then raise exception 'jogo_invalido'; end if;
  if p_scope not in ('equipe', 'geral') then raise exception 'escopo_invalido'; end if;
  return query
    select rank() over (order by case when split_part(p_game, ':', 1) = 'arrancada' then g.best else -g.best end),
           g.owner_id, p.username, p.display_name, g.best, g.owner_id = v_uid
      from public.game_best g join public.profiles p on p.id = g.owner_id
     where g.game = p_game
       and (g.owner_id = v_uid or (
             not exists (select 1 from public.user_blocks b
                          where (b.blocker_id = v_uid and b.blocked_id = g.owner_id) or (b.blocker_id = g.owner_id and b.blocked_id = v_uid))
             and (p_scope = 'geral' or exists (
                   select 1 from public.crew_members a join public.crew_members c on c.crew_id = a.crew_id
                    where a.user_id = v_uid and a.status = 'verified' and c.user_id = g.owner_id and c.status = 'verified'))))
     order by 1, g.updated_at
     limit 30;
end $$;
revoke execute on function public.game_leaderboard(text, text) from public, anonymous;
grant execute on function public.game_leaderboard(text, text) to authenticated;

create or replace function public.game_crew_leaderboard(p_game text)
returns table(rank_pos bigint, crew_id uuid, name text, color text, best integer, players bigint, is_mine boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_uid text := public.require_profile(); v_arr boolean := split_part(p_game, ':', 1) = 'arrancada';
begin
  if not public.game_valid(p_game) then raise exception 'jogo_invalido'; end if;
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
    select per.crew_id as cid, (case when v_arr then min(per.best) else max(per.best) end)::integer as b, count(*) as n
      from per group by per.crew_id
  )
  select rank() over (order by case when v_arr then a.b else -a.b end),
         c.id, c.name, c.color, a.b, a.n,
         exists (select 1 from public.crew_members m where m.crew_id = c.id and m.user_id = v_uid and m.status = 'verified')
    from agg a join public.crews c on c.id = a.cid
   where c.status = 'active'
   order by 1, c.name
   limit 30;
end $$;
revoke all on function public.game_crew_leaderboard(text) from public, anonymous;
grant execute on function public.game_crew_leaderboard(text) to authenticated;

-- Ranking da equipe com teto de 200 posições (equipe grande não devolve milhares de linhas de uma vez).
create or replace function public.crew_leaderboard(p_crew uuid)
 returns table(rank_pos bigint, user_id text, username text, role text, xp integer)
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
#variable_conflict use_column
begin
  perform public.require_profile();
  if not public.is_crew_member(p_crew) then raise exception 'forbidden'; end if;
  return query
    select rank() over (order by cm.xp desc), cm.user_id, p.username, cm.role, cm.xp
      from public.crew_members cm join public.profiles p on p.id = cm.user_id
     where cm.crew_id = p_crew and cm.status = 'verified'
     order by cm.xp desc
     limit 200;
end $function$;

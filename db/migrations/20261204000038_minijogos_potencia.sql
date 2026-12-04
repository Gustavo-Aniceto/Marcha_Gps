-- Minijogos passam a usar a potência (cv) do carro da pessoa: o melhor tempo possível (1000 cv, tudo perfeito) fica
-- em ~8,7 s, então o piso aceito cai de 9,5 s pra 8,0 s. O resto da função não muda.
create or replace function public.submit_game_score(p_game text, p_score integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid text := public.require_profile();
  v_old integer;
  v_best integer;
  v_is_best boolean;
  v_plays integer;
begin
  if p_game = 'arrancada' then
    if p_score is null or p_score < 8000 or p_score > 60000 then raise exception 'pontuacao_invalida'; end if;
  elsif p_game = 'drift' then
    if p_score is null or p_score < 0 or p_score > 200000 then raise exception 'pontuacao_invalida'; end if;
  else
    raise exception 'jogo_invalido';
  end if;
  delete from public.game_runs where owner_id = v_uid and created_at < now() - interval '2 days';
  insert into public.game_runs (owner_id, game, score) values (v_uid, p_game, p_score);
  select best into v_old from public.game_best where owner_id = v_uid and game = p_game;
  v_is_best := p_score > 0 and (v_old is null or (p_game = 'arrancada' and p_score < v_old) or (p_game = 'drift' and p_score > v_old));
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

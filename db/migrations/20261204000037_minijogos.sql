-- Minijogos (arrancada e drift): só o MELHOR resultado de cada pessoa fica guardado, pra ranking da equipe.
-- O jogo roda no aparelho e todo mundo usa o mesmo carro de teste: mede habilidade, não o carro, e nada vem do GPS
-- (regra do projeto: nada que premie velocidade na rua). Escrita só por `submit_game_score` (valida faixa e limita volume).
create table public.game_best (
  owner_id   text not null references public.profiles (id) on delete cascade on update cascade,
  game       text not null check (game in ('arrancada', 'drift')),
  best       integer not null check (best > 0),   -- arrancada: tempo em ms (menor é melhor); drift: pontos (maior é melhor)
  plays      integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (owner_id, game)
);
alter table public.game_best enable row level security;
revoke all on public.game_best from public, anonymous, authenticated;
grant select on public.game_best to authenticated;
create policy game_best_own on public.game_best for select to authenticated using (owner_id = public.current_uid());

-- registro curto só pra limitar volume (apagado depois de 2 dias)
create table public.game_runs (
  id         bigint generated always as identity primary key,
  owner_id   text not null references public.profiles (id) on delete cascade on update cascade,
  game       text not null,
  score      integer not null,
  created_at timestamptz not null default now()
);
create index on public.game_runs (owner_id, created_at);
alter table public.game_runs enable row level security;
revoke all on public.game_runs from public, anonymous, authenticated;
create trigger game_runs_rate before insert on public.game_runs
  for each row execute function public.enforce_rate('owner_id', '120', '600');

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
    if p_score is null or p_score < 9500 or p_score > 60000 then raise exception 'pontuacao_invalida'; end if;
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
    -- drift sem nenhum ponto não vale registro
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

-- Ranking: 'equipe' = quem divide equipe verificada comigo (e eu); 'geral' = todo mundo. Sem quem bloqueou/foi bloqueado.
create or replace function public.game_leaderboard(p_game text, p_scope text default 'equipe')
returns table(rank_pos bigint, user_id text, username text, display_name text, best integer, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_uid text := public.require_profile();
begin
  if p_game not in ('arrancada', 'drift') then raise exception 'jogo_invalido'; end if;
  if p_scope not in ('equipe', 'geral') then raise exception 'escopo_invalido'; end if;
  return query
    select rank() over (order by case when p_game = 'arrancada' then g.best else -g.best end),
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

-- exportação de dados passa a incluir os melhores resultados dos jogos
create or replace function public.my_data_export()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid text := public.require_profile();
begin
  return jsonb_build_object(
    'gerado_em', now(),
    'perfil', (select to_jsonb(p) - 'is_master' from public.profiles p where p.id = v_uid),
    'carros', coalesce((select jsonb_agg(to_jsonb(c)) from public.cars c where c.owner_id = v_uid), '[]'),
    'ficha_dos_carros', coalesce((select jsonb_agg(to_jsonb(s) - 'owner_id') from public.car_sheets s where s.owner_id = v_uid), '[]'),
    'modificacoes', coalesce((select jsonb_agg(to_jsonb(m) - 'owner_id') from public.car_mods m where m.owner_id = v_uid), '[]'),
    'gastos', coalesce((select jsonb_agg(jsonb_build_object('carro', x.car_id, 'tipo', x.kind, 'valor_reais', x.amount_cents / 100.0,
                                                            'dia', x.spent_on, 'km', x.km, 'nota', x.note))
                          from public.car_expenses x where x.owner_id = v_uid), '[]'),
    'dinamometro', coalesce((select jsonb_agg(to_jsonb(d) - 'owner_id') from public.car_dyno d where d.owner_id = v_uid), '[]'),
    'oficina', coalesce((select jsonb_agg(jsonb_build_object('tipo', i.kind, 'x', i.x, 'y', i.y, 'giro', i.rot))
                           from public.garage_items i where i.owner_id = v_uid), '[]'),
    'equipes', coalesce((select jsonb_agg(jsonb_build_object('equipe', cr.name, 'papel', m.role, 'status', m.status,
                                                             'desde', m.joined_at))
                           from public.crew_members m join public.crews cr on cr.id = m.crew_id where m.user_id = v_uid), '[]'),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('texto', x.body, 'foto', x.photo_key, 'em', x.created_at))
                         from public.posts x where x.author_id = v_uid), '[]'),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('texto', x.body, 'em', x.created_at))
                               from public.post_comments x where x.author_id = v_uid), '[]'),
    'avisos_no_mapa', coalesce((select jsonb_agg(jsonb_build_object('tipo', r.kind, 'lat', r.lat, 'lon', r.lon, 'em', r.created_at))
                                  from public.reports r where r.author_id = v_uid), '[]'),
    'presencas_em_eventos', coalesce((select jsonb_agg(jsonb_build_object('evento', e.title, 'dia', e.starts_at))
                                        from public.event_rsvps v join public.events e on e.id = v.event_id
                                       where v.user_id = v_uid), '[]'),
    'zonas_privadas', coalesce((select jsonb_agg(to_jsonb(z) - 'user_id') from public.private_zones z where z.user_id = v_uid), '[]'),
    'mensagens_enviadas', coalesce((select jsonb_agg(jsonb_build_object('tipo', f.kind, 'texto', f.body, 'resposta', f.reply, 'em', f.created_at))
                                      from public.feedback_messages f where f.user_id = v_uid), '[]'),
    'apoiador', (select jsonb_build_object('desde', s.since, 'aparece_no_mural', s.show_in_wall)
                   from public.supporters s where s.user_id = v_uid),
    'minijogos', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.game, 'melhor', g.best, 'partidas', g.plays, 'em', g.updated_at))
                             from public.game_best g where g.owner_id = v_uid), '[]'),
    'historico_de_posicao', 'guardado só por pouco tempo para a equipe; não é exportado em detalhe'
  );
end $$;
revoke execute on function public.my_data_export() from public, anonymous;
grant execute on function public.my_data_export() to authenticated;
revoke execute on function public.my_data_export() from public, anonymous;
grant execute on function public.my_data_export() to authenticated;

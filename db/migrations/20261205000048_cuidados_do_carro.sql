-- Marcha GPS — Cuidados do carro: lembretes de manutenção (óleo, filtros, pastilhas, bateria...) por km e/ou por tempo.
-- Só do dono (RLS própria, como a ficha e os gastos). O km atual é o `car_sheets.km` que a pessoa atualiza.
-- Os avisos nascem em check_my_maintenance() (o app chama ao abrir e ao atualizar o km): "em breve" e "vencida",
-- cada nível uma vez por item (voltam depois que a pessoa marca "fiz agora").
create table public.car_maintenance (
  id             uuid primary key default gen_random_uuid(),
  owner_id       text not null references public.profiles (id) on delete cascade on update cascade,
  car_id         uuid not null references public.cars (id) on delete cascade,
  kind           text not null check (kind in ('oleo', 'filtro_oleo', 'filtro_ar', 'filtro_cabine', 'filtro_comb', 'pastilhas', 'discos',
                                               'fluido_freio', 'bateria', 'velas', 'correia', 'arrefecimento', 'pneus', 'alinhamento',
                                               'revisao', 'outro')),
  title          text not null check (length(btrim(title)) between 2 and 60),
  interval_km    integer check (interval_km is null or interval_km between 500 and 500000),
  interval_days  integer check (interval_days is null or interval_days between 7 and 3650),
  last_km        integer check (last_km is null or last_km between 0 and 2000000),
  last_on        date check (last_on is null or last_on <= current_date + 1),
  notified       text check (notified in ('em_breve', 'vencida')),
  created_at     timestamptz not null default now(),
  check (interval_km is not null or interval_days is not null)
);
create index on public.car_maintenance (car_id);
create index on public.car_maintenance (owner_id);
create unique index car_maintenance_one_kind on public.car_maintenance (car_id, kind) where kind <> 'outro';

alter table public.car_maintenance enable row level security;
grant select, insert, update, delete on public.car_maintenance to authenticated;
create policy car_maintenance_own on public.car_maintenance for all to authenticated
  using (owner_id = auth.user_id())
  with check (owner_id = auth.user_id() and exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.user_id()));
create trigger car_maintenance_total before insert on public.car_maintenance
  for each row execute function public.enforce_total('owner_id', '200');

-- Estado de um item: vencida | em_breve | em_dia | sem_registro (mesma conta de app/src/lib/maintenance.ts).
-- "em breve" = faltam até 10% do intervalo (km: entre 300 e 1.000; dias: entre 7 e 30).
create or replace function public.maintenance_state(p_ikm integer, p_idays integer, p_lkm integer, p_lon date, p_cur integer, p_today date)
returns text language sql immutable as $$
  with x as (
    select case when p_ikm is not null and p_lkm is not null and p_cur is not null then (p_lkm + p_ikm) - p_cur end as km_left,
           case when p_idays is not null and p_lon is not null then (p_lon + p_idays) - p_today end as days_left
  )
  select case
    when km_left is null and days_left is null then 'sem_registro'
    when km_left <= 0 or days_left <= 0 then 'vencida'
    when km_left <= least(1000, greatest(300, round(p_ikm * 0.1))) or days_left <= least(30, greatest(7, round(p_idays * 0.1))) then 'em_breve'
    else 'em_dia' end
  from x;
$$;
revoke execute on function public.maintenance_state(integer, integer, integer, date, integer, date) from public, anonymous;
grant execute on function public.maintenance_state(integer, integer, integer, date, integer, date) to authenticated;

-- Cria os avisos que faltam (só do próprio usuário). Devolve quantos criou.
create or replace function public.check_my_maintenance()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_uid text := public.require_profile();
  r record; v_state text; n integer := 0; v_msg text;
begin
  for r in
    select m.id, m.title, m.notified, m.interval_km, m.interval_days, m.last_km, m.last_on, s.km as cur_km, c.make, c.model
      from public.car_maintenance m
      join public.cars c on c.id = m.car_id
      left join public.car_sheets s on s.car_id = m.car_id
     where m.owner_id = v_uid
  loop
    v_state := public.maintenance_state(r.interval_km, r.interval_days, r.last_km, r.last_on, r.cur_km, current_date);
    if v_state in ('em_dia', 'sem_registro') then
      if r.notified is not null then update public.car_maintenance set notified = null where id = r.id; end if;
    elsif r.notified is distinct from v_state and coalesce(r.notified, '') <> 'vencida' then
      update public.car_maintenance set notified = v_state where id = r.id;
      v_msg := case when v_state = 'vencida' then 'Venceu: ' else 'Está chegando a hora: ' end || r.title;
      insert into public.notifications (user_id, kind, topic, title, body, link)
      values (v_uid, 'manutencao', 'social', left(v_msg, 120), left(coalesce(r.make, '') || ' ' || coalesce(r.model, '') || ' · abra Garagem > Cuidados', 300), '/garagem');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.check_my_maintenance() from public, anonymous;
grant execute on function public.check_my_maintenance() to authenticated;

-- exportação de dados inclui os cuidados do carro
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
    'cuidados_do_carro', coalesce((select jsonb_agg(jsonb_build_object('carro', x.car_id, 'item', x.title, 'a_cada_km', x.interval_km, 'a_cada_dias', x.interval_days,
                                                                       'ultima_km', x.last_km, 'ultima_data', x.last_on))
                                     from public.car_maintenance x where x.owner_id = v_uid), '[]'),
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
    'lugares_salvos', coalesce((select jsonb_agg(jsonb_build_object('nome', l.name, 'tipo', l.kind, 'lat', l.lat, 'lon', l.lon, 'em', l.created_at))
                                  from public.saved_places l where l.owner_id = v_uid), '[]'),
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

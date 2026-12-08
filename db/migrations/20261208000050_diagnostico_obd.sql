-- Marcha GPS — Diagnóstico OBD: histórico dos códigos de falha lidos pelo adaptador Bluetooth (ELM327).
-- Só do dono (RLS própria). A leitura acontece no aparelho; aqui só guardamos o resultado (códigos, luz da injeção, km, VIN).
-- Dados ao vivo (rotação, temperatura...) e velocidade NÃO são guardados.
create table public.car_obd_scans (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null references public.profiles (id) on delete cascade on update cascade,
  car_id      uuid not null references public.cars (id) on delete cascade,
  mil         boolean,
  km          integer check (km is null or km between 0 and 2000000),
  codes       text[] not null default '{}' check (cardinality(codes) <= 40),
  pending     text[] not null default '{}' check (cardinality(pending) <= 40),
  vin         text check (vin is null or vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  cleared     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index on public.car_obd_scans (car_id, created_at desc);
create index on public.car_obd_scans (owner_id);

alter table public.car_obd_scans enable row level security;
grant select, insert, delete on public.car_obd_scans to authenticated;
create policy car_obd_scans_own on public.car_obd_scans for all to authenticated
  using (owner_id = auth.user_id())
  with check (owner_id = auth.user_id() and exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.user_id()));
create trigger car_obd_scans_rate before insert on public.car_obd_scans
  for each row execute function public.enforce_rate('owner_id', '20', '60');
create trigger car_obd_scans_total before insert on public.car_obd_scans
  for each row execute function public.enforce_total('owner_id', '300');

-- formato dos códigos (P0133, C0035, B1000, U0100)
create or replace function public.obd_codes_ok(p text[]) returns boolean language sql immutable as $$
  select coalesce(bool_and(c ~ '^[PCBU][0-3][0-9A-F]{3}$'), true) from unnest(p) c;
$$;
revoke execute on function public.obd_codes_ok(text[]) from public, anonymous;
grant execute on function public.obd_codes_ok(text[]) to authenticated;
alter table public.car_obd_scans add constraint car_obd_scans_codes_fmt check (public.obd_codes_ok(codes) and public.obd_codes_ok(pending));

-- exportação de dados inclui os diagnósticos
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
    'diagnosticos_obd', coalesce((select jsonb_agg(jsonb_build_object('carro', x.car_id, 'em', x.created_at, 'km', x.km, 'luz_da_injecao', x.mil,
                                                                      'codigos', x.codes, 'pendentes', x.pending, 'vin', x.vin, 'apagou_codigos', x.cleared))
                                   from public.car_obd_scans x where x.owner_id = v_uid), '[]'),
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

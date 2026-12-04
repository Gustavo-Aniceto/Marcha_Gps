-- Favoritos e checkpoints: lugares que a pessoa marca (rolê, destino favorito ou favorito comum).
-- Só dela: ninguém mais lê (nem a equipe), não entra no mapa nem em visible_cars().
create table public.saved_places (
  id          uuid primary key default gen_random_uuid(),
  owner_id    text not null references public.profiles (id) on delete cascade on update cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  detail      text check (detail is null or length(detail) <= 160),
  lat         double precision not null check (lat between -90 and 90),
  lon         double precision not null check (lon between -180 and 180),
  kind        text not null default 'favorito' check (kind in ('favorito', 'role', 'destino')),
  created_at  timestamptz not null default now()
);
create index on public.saved_places (owner_id, created_at desc);

alter table public.saved_places enable row level security;
create policy saved_places_own on public.saved_places for all to authenticated
  using (owner_id = auth.user_id()) with check (owner_id = auth.user_id() and public.has_profile());
grant select, insert, delete on public.saved_places to authenticated;
grant update (name, kind) on public.saved_places to authenticated;

create trigger saved_places_rate before insert on public.saved_places
  for each row execute function public.enforce_rate('owner_id', '60', '200');
create trigger saved_places_total before insert on public.saved_places
  for each row execute function public.enforce_total('owner_id', '100');

-- exportação de dados inclui os lugares salvos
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

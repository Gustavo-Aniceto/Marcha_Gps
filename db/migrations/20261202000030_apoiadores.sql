-- Marcha GPS — "Ajude o desenvolvedor": quem apoiou por Pix vira apoiador vitalício.
-- O Pix em si acontece fora do app (banco da pessoa). O Adm Master confere no extrato e libera aqui.
-- Vantagens que o banco guarda: selo + moldura dourada no perfil, nome no mural (se a pessoa quiser) e +3 convites (uma vez).
-- Nada aqui mexe em mapa, privacidade, pontos ou avisos de segurança.

create table public.supporters (
  user_id      text primary key references public.profiles (id) on delete cascade on update cascade,
  since        timestamptz not null default now(),
  show_in_wall boolean not null default true,
  granted_by   text references public.profiles (id) on delete set null on update cascade
);
alter table public.supporters enable row level security;
create policy supporters_own_select on public.supporters for select to authenticated using (user_id = auth.user_id());
grant select on public.supporters to authenticated;
-- escrita só pelas funções abaixo

-- Adm Master libera (ou refaz) o selo; os 3 convites extras vêm só na primeira vez
create or replace function public.master_add_supporter(p_username text)
returns void language plpgsql security definer set search_path = public as $$
declare v_me text := public.require_profile(); v_uid text; v_rows int;
begin
  if not exists (select 1 from public.profiles where id = v_me and is_master) then raise exception 'forbidden'; end if;
  select id into v_uid from public.profiles where username = lower(trim(coalesce(p_username, '')));
  if v_uid is null then raise exception 'not_found'; end if;
  insert into public.supporters (user_id, granted_by) values (v_uid, v_me) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    update public.profiles set invites_left = invites_left + 3 where id = v_uid;
    insert into public.notifications (user_id, kind, topic, title, body, link)
    values (v_uid, 'apoio', 'social', 'Obrigado por apoiar o Marcha GPS!',
            'Você virou apoiador pra sempre: selo e moldura dourada no perfil e mais 3 convites.', '/apoie');
  end if;
end $$;

create or replace function public.master_remove_supporter(p_username text)
returns void language plpgsql security definer set search_path = public as $$
declare v_me text := public.require_profile();
begin
  if not exists (select 1 from public.profiles where id = v_me and is_master) then raise exception 'forbidden'; end if;
  delete from public.supporters where user_id = (select id from public.profiles where username = lower(trim(coalesce(p_username, ''))));
  if not found then raise exception 'not_found'; end if;
end $$;

-- Mural: só quem escolheu aparecer; o mais antigo primeiro
create or replace function public.supporters_wall()
returns table (username text, avatar_key text, since timestamptz)
language sql stable security definer set search_path = public as $$
  select p.username, p.avatar_key, s.since
    from public.supporters s join public.profiles p on p.id = s.user_id
   where public.has_profile() and s.show_in_wall
   order by s.since asc limit 200;
$$;

create or replace function public.my_supporter()
returns table (since timestamptz, show_in_wall boolean)
language sql stable security definer set search_path = public as $$
  select s.since, s.show_in_wall from public.supporters s where s.user_id = auth.user_id();
$$;

create or replace function public.set_wall_visibility(p_show boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_me text := public.require_profile();
begin
  update public.supporters set show_in_wall = coalesce(p_show, true) where user_id = v_me;
  if not found then raise exception 'not_found'; end if;
end $$;

revoke all on function public.master_add_supporter(text), public.master_remove_supporter(text), public.supporters_wall(),
                       public.my_supporter(), public.set_wall_visibility(boolean) from public, anonymous;
grant execute on function public.master_add_supporter(text), public.master_remove_supporter(text), public.supporters_wall(),
                          public.my_supporter(), public.set_wall_visibility(boolean) to authenticated;

-- Perfil público ganha o selo
drop function public.public_profile(text);
create function public.public_profile(p_username text)
returns table (id text, username text, avatar_key text, joined_at timestamptz, car jsonb, posts bigint, mine boolean,
               display_name text, bio text, supporter boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_key, p.created_at,
         (select jsonb_build_object('make', c.make, 'model', c.model, 'year', c.year, 'color', c.color,
                                    'ride_height_cm', c.ride_height_cm, 'suspension', c.suspension, 'rim', c.rim,
                                    'neon', c.neon, 'spoiler', c.spoiler,
                                    'body_type', c.body_type, 'tint', c.tint,
                                    'version', c.fipe_version, 'fuel', c.fipe_fuel,
                                    'photos', to_jsonb(c.photo_paths[1:3]))
            from public.cars c where c.owner_id = p.id and c.is_active),
         (select count(*) from public.posts x where x.author_id = p.id and x.crew_id is null),
         p.id = auth.user_id(),
         p.display_name, p.bio,
         exists (select 1 from public.supporters s where s.user_id = p.id)
    from public.profiles p
   where public.has_profile() and p.username = lower(trim(p_username));
$$;
revoke execute on function public.public_profile(text) from public, anonymous;
grant execute on function public.public_profile(text) to authenticated;

-- "Baixar meus dados" inclui o apoio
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
    'historico_de_posicao', 'guardado só por pouco tempo para a equipe; não é exportado em detalhe'
  );
end $$;
revoke execute on function public.my_data_export() from public, anonymous;
grant execute on function public.my_data_export() to authenticated;

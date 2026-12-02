-- 1) Convites: fundador com 30; master sem limite (já era) + lote de convites pra campanha
-- 2) SOS: pedido de ajuda (batida, carro quebrado, ajuda) com a posição exata pras equipes da pessoa
-- 3) Números da equipe pro fundador/admin (só da própria equipe)
-- 4) Tutorial obrigatório pra quem é novo

-------------------------------------------------------------------------------
-- 1) Convites
-------------------------------------------------------------------------------
update public.profiles p set invites_left = greatest(p.invites_left, 30)
 where exists (select 1 from public.crew_members m
                where m.user_id = p.id and m.role = 'founder' and m.status = 'verified');

create or replace function public.review_crew_request(p_request uuid, p_decision text, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_req  public.crew_requests;
  v_crew uuid;
begin
  if not public.is_master(v_uid) then raise exception 'forbidden'; end if;
  if p_decision not in ('approved', 'rejected', 'more_info') then raise exception 'invalid_decision'; end if;

  select * into v_req from public.crew_requests where id = p_request for update;
  if not found then raise exception 'request_not_found'; end if;
  if v_req.status in ('approved', 'rejected') then raise exception 'already_reviewed'; end if;

  if p_decision = 'approved' then
    insert into public.crews (name, city_id, instagram, founder_code)
    values (v_req.name, v_req.city_id, v_req.instagram,
            (select i.code from public.invites i
              where i.used_by = v_req.requester_id and i.kind = 'founder'
                and not exists (select 1 from public.crews x where x.founder_code = i.code)
              order by i.used_at limit 1))
    returning id into v_crew;
    insert into public.crew_members (crew_id, user_id, role, status, verified_at)
    values (v_crew, v_req.requester_id, 'founder', 'verified', now())
    on conflict (crew_id, user_id) do nothing;
    -- fundador começa com 30 convites pro app
    update public.profiles set invites_left = greatest(invites_left, 30) where id = v_req.requester_id;
  end if;

  update public.crew_requests
     set status = p_decision, master_note = p_note, reviewed_by = v_uid, reviewed_at = now(), crew_id = v_crew
   where id = p_request;
  return v_crew;
end $$;

-- campanha (ex.: Instagram): o master gera vários convites pro app de uma vez
create or replace function public.create_invites_batch(p_count int, p_days int default 30)
returns table (out_code text, out_expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_code text;
  v_exp  timestamptz := now() + make_interval(days => p_days);
begin
  if not public.is_master(v_uid) then raise exception 'forbidden'; end if;
  if p_count is null or p_count < 1 or p_count > 100 then raise exception 'invalid_count'; end if;
  if p_days is null or p_days < 1 or p_days > 90 then raise exception 'invalid_days'; end if;
  for i in 1..p_count loop
    loop
      v_code := upper(substr(md5(random()::text || clock_timestamp()::text || i::text), 1, 4) || '-' ||
                      substr(md5(random()::text || clock_timestamp()::text), 1, 4));
      begin
        insert into public.invites (code, kind, crew_id, created_by, expires_at) values (v_code, 'app', null, v_uid, v_exp);
        out_code := v_code; out_expires_at := v_exp;
        return next;
        exit;
      exception when unique_violation then null;
      end;
    end loop;
  end loop;
end $$;
revoke all on function public.create_invites_batch(int, int) from public;
grant execute on function public.create_invites_batch(int, int) to authenticated;

-------------------------------------------------------------------------------
-- 2) SOS
-------------------------------------------------------------------------------
create table public.sos_alerts (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles(id) on update cascade on delete cascade,
  kind        text not null check (kind in ('batida', 'quebrou', 'ajuda')),
  message     text check (message is null or length(message) <= 200),
  lat         double precision not null check (lat between -90 and 90),
  lon         double precision not null check (lon between -180 and 180),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index sos_alerts_user_idx on public.sos_alerts (user_id, created_at desc);
create index sos_alerts_open_idx on public.sos_alerts (created_at desc) where resolved_at is null;
alter table public.sos_alerts enable row level security;
-- só o próprio lê direto; o resto é pelas funções (que conferem equipe e bloqueio)
create policy sos_alerts_own on public.sos_alerts for select to authenticated using (user_id = auth.user_id());

create table public.sos_responders (
  sos_id     uuid not null references public.sos_alerts(id) on delete cascade,
  user_id    text not null references public.profiles(id) on update cascade on delete cascade,
  created_at timestamptz not null default now(),
  primary key (sos_id, user_id)
);
alter table public.sos_responders enable row level security;
create policy sos_responders_own on public.sos_responders for select to authenticated using (user_id = auth.user_id());
grant select on public.sos_alerts, public.sos_responders to authenticated;

-- SOS aberto: sem "resolvido" e com menos de 12 h
create or replace function public.sos_open(s public.sos_alerts) returns boolean language sql stable as $$
  select s.resolved_at is null and s.created_at > now() - interval '12 hours';
$$;

-- quem recebe: membros verificados de qualquer equipe da pessoa (sem bloqueio entre os dois)
create or replace function public.sos_recipients(p_user text)
returns table (user_id text) language sql stable security definer set search_path = public as $$
  select distinct m.user_id
    from public.crew_members mine
    join public.crew_members m on m.crew_id = mine.crew_id and m.status = 'verified'
    join public.crews c on c.id = mine.crew_id and c.status = 'active'
   where mine.user_id = p_user and m.user_id <> p_user
     and not exists (select 1 from public.user_blocks b
                      where (b.blocker_id = p_user and b.blocked_id = m.user_id)
                         or (b.blocker_id = m.user_id and b.blocked_id = p_user));
$$;
revoke all on function public.sos_recipients(text) from public, authenticated;

create or replace function public.sos_can_see(p_sos uuid, p_uid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sos_alerts s where s.id = p_sos
                   and (s.user_id = p_uid or p_uid in (select user_id from public.sos_recipients(s.user_id))));
$$;
revoke all on function public.sos_can_see(uuid, text) from public, authenticated;

create or replace function public.sos_kind_text(p_kind text) returns text language sql immutable as $$
  select case p_kind when 'batida' then 'Bateu o carro' when 'quebrou' then 'O carro quebrou' else 'Precisa de ajuda' end;
$$;

-- pede ajuda (ou atualiza o pedido aberto: posição, tipo, recado). Notifica as equipes só na primeira vez.
create or replace function public.send_sos(p_kind text, p_lat double precision, p_lon double precision, p_message text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_name text;
  v_id   uuid;
  v_msg  text := nullif(left(trim(coalesce(p_message, '')), 200), '');
begin
  if p_kind not in ('batida', 'quebrou', 'ajuda') then raise exception 'invalid_kind'; end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'sos_sem_posicao';
  end if;

  select s.id into v_id from public.sos_alerts s
   where s.user_id = v_uid and public.sos_open(s) order by s.created_at desc limit 1 for update;
  if v_id is not null then
    update public.sos_alerts set kind = p_kind, lat = p_lat, lon = p_lon, message = coalesce(v_msg, message), updated_at = now()
     where id = v_id;
    return v_id;
  end if;

  if not exists (select 1 from public.sos_recipients(v_uid)) then raise exception 'sos_sem_equipe'; end if;
  if (select count(*) from public.sos_alerts where user_id = v_uid and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'sos_limite';
  end if;

  insert into public.sos_alerts (user_id, kind, message, lat, lon) values (v_uid, p_kind, v_msg, p_lat, p_lon)
  returning id into v_id;
  select username into v_name from public.profiles where id = v_uid;
  -- SOS não segue a preferência de notificação: vai pra todo mundo das equipes
  insert into public.notifications (user_id, kind, topic, title, body, link)
  select r.user_id, 'sos', 'equipes', left('SOS: @' || v_name || ' precisa de ajuda', 120),
         left(public.sos_kind_text(p_kind) || coalesce(' · ' || v_msg, '') || '. Toque pra ver onde.', 300),
         '/sos/' || v_id
    from public.sos_recipients(v_uid) r;
  return v_id;
end $$;
revoke all on function public.send_sos(text, double precision, double precision, text) from public;
grant execute on function public.send_sos(text, double precision, double precision, text) to authenticated;

-- pedidos abertos que eu vejo (o meu e os das minhas equipes)
create or replace function public.sos_feed()
returns table (id uuid, username text, avatar_key text, kind text, message text, lat double precision, lon double precision,
               created_at timestamptz, updated_at timestamptz, mine boolean, responders int, i_am_going boolean, going text[])
language sql stable security definer set search_path = public as $$
  select s.id, p.username, p.avatar_key, s.kind, s.message, s.lat, s.lon, s.created_at, s.updated_at,
         s.user_id = public.current_uid(),
         (select count(*)::int from public.sos_responders r where r.sos_id = s.id),
         exists (select 1 from public.sos_responders r where r.sos_id = s.id and r.user_id = public.current_uid()),
         array(select q.username from public.sos_responders r join public.profiles q on q.id = r.user_id
                where r.sos_id = s.id order by r.created_at)
    from public.sos_alerts s join public.profiles p on p.id = s.user_id
   where public.sos_open(s) and public.sos_can_see(s.id, public.current_uid())
   order by s.created_at desc;
$$;
revoke all on function public.sos_feed() from public;
grant execute on function public.sos_feed() to authenticated;

-- um SOS (aberto ou já resolvido) pra tela de detalhe
create or replace function public.sos_detail(p_id uuid)
returns table (id uuid, username text, avatar_key text, kind text, message text, lat double precision, lon double precision,
               created_at timestamptz, updated_at timestamptz, resolved_at timestamptz, mine boolean, i_am_going boolean, going text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sos_can_see(p_id, public.current_uid()) then raise exception 'forbidden'; end if;
  return query
  select s.id, p.username, p.avatar_key, s.kind, s.message, s.lat, s.lon, s.created_at, s.updated_at,
         case when public.sos_open(s) then null else coalesce(s.resolved_at, s.created_at + interval '12 hours') end,
         s.user_id = public.current_uid(),
         exists (select 1 from public.sos_responders r where r.sos_id = s.id and r.user_id = public.current_uid()),
         array(select q.username from public.sos_responders r join public.profiles q on q.id = r.user_id
                where r.sos_id = s.id order by r.created_at)
    from public.sos_alerts s join public.profiles p on p.id = s.user_id
   where s.id = p_id;
end $$;
revoke all on function public.sos_detail(uuid) from public;
grant execute on function public.sos_detail(uuid) to authenticated;

-- "Estou indo": avisa quem pediu
create or replace function public.sos_going(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid text := public.require_profile(); v_s public.sos_alerts; v_name text;
begin
  select * into v_s from public.sos_alerts where id = p_id;
  if not found or not public.sos_open(v_s) then raise exception 'sos_fechado'; end if;
  if v_s.user_id = v_uid or not public.sos_can_see(p_id, v_uid) then raise exception 'forbidden'; end if;
  insert into public.sos_responders (sos_id, user_id) values (p_id, v_uid) on conflict do nothing;
  if found then
    select username into v_name from public.profiles where id = v_uid;
    insert into public.notifications (user_id, kind, topic, title, body, link)
    values (v_s.user_id, 'sos', 'equipes', left('@' || v_name || ' está indo te ajudar', 120), 'Fica onde está, se for seguro.', '/sos/' || p_id);
  end if;
end $$;
revoke all on function public.sos_going(uuid) from public;
grant execute on function public.sos_going(uuid) to authenticated;

-- "Tá tudo bem": quem pediu (ou admin de uma equipe dele) fecha; avisa quem tinha recebido
create or replace function public.resolve_sos(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid text := public.require_profile(); v_s public.sos_alerts; v_name text;
begin
  select * into v_s from public.sos_alerts where id = p_id for update;
  if not found then raise exception 'sos_fechado'; end if;
  if v_s.user_id <> v_uid and not exists (
       select 1 from public.crew_members mine join public.crew_members a on a.crew_id = mine.crew_id
        where mine.user_id = v_s.user_id and a.user_id = v_uid and a.status = 'verified' and a.role in ('founder', 'admin')) then
    raise exception 'forbidden';
  end if;
  if v_s.resolved_at is not null then return; end if;
  update public.sos_alerts set resolved_at = now() where id = p_id;
  select username into v_name from public.profiles where id = v_s.user_id;
  insert into public.notifications (user_id, kind, topic, title, body, link)
  select r.user_id, 'sos', 'equipes', left('Tudo certo com @' || v_name, 120), 'O pedido de ajuda foi encerrado.', '/sos/' || p_id
    from public.sos_recipients(v_s.user_id) r where r.user_id <> v_uid;
end $$;
revoke all on function public.resolve_sos(uuid) from public;
grant execute on function public.resolve_sos(uuid) to authenticated;

-------------------------------------------------------------------------------
-- 3) Números da equipe (fundador/admin da própria equipe; master vê qualquer uma)
-------------------------------------------------------------------------------
create or replace function public.crew_stats(p_crew uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid text := public.require_profile();
begin
  if not (public.is_crew_admin(p_crew, v_uid) or public.is_master(v_uid)) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'name', (select name from public.crews where id = p_crew),
    'members', jsonb_build_object(
      'verified', (select count(*) from public.crew_members where crew_id = p_crew and status = 'verified'),
      'pending', (select count(*) from public.crew_members where crew_id = p_crew and status = 'pending'),
      'joined_30d', (select count(*) from public.crew_members where crew_id = p_crew and joined_at > now() - interval '30 days'),
      'active_7d', (select count(*) from public.crew_members m join public.profiles p on p.id = m.user_id
                     where m.crew_id = p_crew and p.last_seen_at > now() - interval '7 days'),
      'with_car', (select count(distinct c.owner_id) from public.cars c join public.crew_members m on m.user_id = c.owner_id
                    where m.crew_id = p_crew),
      'staff', (select count(*) from public.crew_members where crew_id = p_crew and status = 'verified' and role in ('admin', 'staff'))),
    'requests_open', (select count(*) from public.crew_join_requests where crew_id = p_crew and status = 'pending'),
    'activity_30d', jsonb_build_object(
      'posts', (select count(*) from public.posts where crew_id = p_crew and hidden_at is null and created_at > now() - interval '30 days'),
      'events', (select count(*) from public.events where crew_id = p_crew and created_at > now() - interval '30 days'),
      'checkins', (select count(*) from public.member_checkins where crew_id = p_crew and created_at > now() - interval '30 days'),
      'convoys', (select count(*) from public.convoys where crew_id = p_crew and created_at > now() - interval '30 days'),
      'sos', (select count(*) from public.sos_alerts s join public.crew_members m on m.user_id = s.user_id
               where m.crew_id = p_crew and s.created_at > now() - interval '30 days')),
    'events_upcoming', (select count(*) from public.events where crew_id = p_crew and ends_at > now()),
    'joins_14d', coalesce((select jsonb_agg(jsonb_build_object('day', d::date, 'n',
                     (select count(*) from public.crew_members m where m.crew_id = p_crew
                         and m.joined_at >= d and m.joined_at < d + interval '1 day')) order by d)
                   from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d), '[]'),
    'top_xp', coalesce((select jsonb_agg(x) from (
                 select jsonb_build_object('username', p.username, 'xp', m.xp, 'role', m.role) x
                   from public.crew_members m join public.profiles p on p.id = m.user_id
                  where m.crew_id = p_crew and m.status = 'verified'
                  order by m.xp desc, m.joined_at limit 5) t), '[]'));
end $$;
revoke all on function public.crew_stats(uuid) from public;
grant execute on function public.crew_stats(uuid) to authenticated;

-------------------------------------------------------------------------------
-- 4) Tutorial obrigatório pra quem é novo (quem já usava fica como feito)
-------------------------------------------------------------------------------
alter table public.profiles add column tutorial_done_at timestamptz;
update public.profiles set tutorial_done_at = now();

create or replace function public.mark_tutorial_done()
returns void language sql security definer set search_path = public as $$
  update public.profiles set tutorial_done_at = coalesce(tutorial_done_at, now()) where id = public.current_uid();
$$;
revoke all on function public.mark_tutorial_done() from public;
grant execute on function public.mark_tutorial_done() to authenticated;

drop function public.my_profile();
create function public.my_profile()
returns table (id text, username text, is_master boolean, invites_left integer, visibility text, precise_for_scene boolean,
               delay_minutes integer, avatar_key text, display_name text, bio text, notify_prefs jsonb, joined_at timestamptz,
               tutorial_done boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.is_master, p.invites_left, p.visibility, p.precise_for_scene, p.delay_minutes, p.avatar_key,
         p.display_name, p.bio, p.notify_prefs, p.created_at, p.tutorial_done_at is not null
    from public.profiles p
   where p.id = auth.user_id();
$$;
revoke all on function public.my_profile() from public;
grant execute on function public.my_profile() to authenticated;

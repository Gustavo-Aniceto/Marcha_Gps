-- Modo evento: o QR aparece no celular do master/fundador/staff; cada pessoa escaneia e ganha o próprio convite.
-- Convite ligado a um evento: quem entrar com ele já fica com presença confirmada (event_rsvps).

alter table public.invites add column if not exists event_id uuid references public.events (id) on delete set null;

-- eventos em que eu posso distribuir convites: da minha equipe ou de equipe convidada (staff+), ainda não acabados,
-- começando em até 14 dias. O master vê todos.
create or replace function public.my_event_invite_events()
returns table (id uuid, title text, starts_at timestamptz, ends_at timestamptz, place_name text, crew_name text)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.starts_at, e.ends_at, e.place_name, c.name
    from public.events e join public.crews c on c.id = e.crew_id
   where e.ends_at > now() and e.starts_at < now() + interval '14 days'
     and (public.is_master(public.current_uid())
          or public.is_crew_staff(e.crew_id, public.current_uid())
          or exists (select 1 from public.event_guest_crews g
                      where g.event_id = e.id and public.is_crew_staff(g.crew_id, public.current_uid())))
   order by e.starts_at
$$;

-- convite pro app ligado (ou não) a um evento. Gasta 1 convite (master não gasta), igual ao create_invite.
create or replace function public.create_event_invite(p_event uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_code text;
begin
  if p_event is not null and not exists (select 1 from public.my_event_invite_events() x where x.id = p_event) then
    raise exception 'forbidden';
  end if;
  v_code := public.create_invite('app');
  update public.invites set event_id = p_event where code = v_code;
  return v_code;
end $$;

-- quem entra com convite de evento já fica com presença confirmada nele
create or replace function public.redeem_invite(p_code text, p_username text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.user_id();
  v_inv public.invites;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_inv from public.invites where code = upper(trim(p_code)) for update;
  if not found then raise exception 'invite_not_found'; end if;
  if v_inv.used_by is not null or v_inv.used_at is not null then raise exception 'invite_used'; end if;
  if v_inv.expires_at < now() then raise exception 'invite_expired'; end if;
  if v_inv.created_by = v_uid then raise exception 'own_invite'; end if;
  if public.has_profile(v_uid) then raise exception 'already_registered'; end if;
  if p_username is null then raise exception 'username_required'; end if;

  insert into public.profiles (id, username, invited_by)
  values (v_uid, lower(trim(p_username)), v_inv.created_by);

  update public.invites set used_by = v_uid, used_at = now() where code = v_inv.code;

  if v_inv.event_id is not null then
    insert into public.event_rsvps (event_id, user_id) values (v_inv.event_id, v_uid) on conflict do nothing;
  end if;
  return null;
end $$;

-- quem usou meus convites (pro modo evento mostrar "@fulano entrou")
create or replace function public.my_invite_status(p_code text)
returns table (used boolean, username text)
language sql stable security definer set search_path = public as $$
  select i.used_at is not null, p.username
    from public.invites i left join public.profiles p on p.id = i.used_by
   where i.code = upper(trim(p_code)) and i.created_by = public.current_uid()
$$;

revoke all on function public.my_event_invite_events(), public.create_event_invite(uuid), public.my_invite_status(text) from public;
grant execute on function public.my_event_invite_events(), public.create_event_invite(uuid), public.my_invite_status(text) to authenticated;

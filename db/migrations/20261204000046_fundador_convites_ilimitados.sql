-- Fundador de equipe gera convites pro app sem limite, igual ao Adm Master (pedido do dono do app, 04/12/2026).
-- Fundador = fundador verificado de equipe ativa (is_founder_anywhere). Os outros continuam gastando invites_left.
-- Trava contra abuso (conta de fundador roubada, robô): até 200 convites em 24 h pro fundador.

create or replace function public.unlimited_invites(p_uid text default public.current_uid())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_master(p_uid) or public.is_founder_anywhere(p_uid);
$$;
revoke all on function public.unlimited_invites(text) from public, anonymous;
grant execute on function public.unlimited_invites(text) to authenticated;

create or replace function public.create_invite(p_kind text default 'app')
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_code text;
begin
  if p_kind = 'founder' then
    if not public.is_master(v_uid) then raise exception 'forbidden'; end if;
  elsif p_kind = 'app' then
    if public.is_master(v_uid) then
      null;
    elsif public.is_founder_anywhere(v_uid) then
      if (select count(*) from public.invites
           where created_by = v_uid and created_at > now() - interval '24 hours') >= 200 then
        raise exception 'invite_rate';
      end if;
    else
      -- quem convida responde por quem entra: precisa estar verificado em alguma equipe
      if not public.is_verified_anywhere(v_uid) then raise exception 'forbidden'; end if;
      update public.profiles set invites_left = invites_left - 1
       where id = v_uid and invites_left > 0;
      if not found then raise exception 'no_invites_left'; end if;
    end if;
  else
    raise exception 'invalid_kind';
  end if;

  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4) || '-' ||
                    substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    begin
      insert into public.invites (code, kind, crew_id, created_by, expires_at)
      values (v_code, p_kind, null, v_uid,
              case when p_kind = 'founder' then 'infinity'::timestamptz else now() + interval '7 days' end);
      exit;
    exception when unique_violation then
      null; -- tenta outro código
    end;
  end loop;
  return v_code;
end $$;
revoke execute on function public.create_invite(text) from public, anonymous;
grant execute on function public.create_invite(text) to authenticated;

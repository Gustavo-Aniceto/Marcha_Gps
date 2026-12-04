-- 1) Todo mundo aparece na Cena ao vivo assim que entra (pedido do dono do app, 04/12/2026).
--    Vale pra contas novas (padrão) e pra todas as que já existiam. Cada um muda quando quiser em Conta > visibilidade.
update public.profiles set visibility = 'scene', visibility_crew = null where visibility <> 'scene' or visibility_crew is not null;
alter table public.profiles alter column visibility set default 'scene';

-- 2) Código único de campanha: um código só que várias pessoas usam (até max_uses), com o registro de quem usou.
alter table public.invites
  add column max_uses integer not null default 1 check (max_uses between 1 and 1000),
  add column label text check (label is null or length(label) <= 60);

create table public.invite_uses (
  code     text not null references public.invites (code) on delete cascade on update cascade,
  user_id  text not null references public.profiles (id) on delete cascade on update cascade,
  used_at  timestamptz not null default now(),
  primary key (code, user_id)
);
create index on public.invite_uses (user_id);
alter table public.invite_uses enable row level security;   -- sem policy: só as funções abaixo leem

insert into public.invite_uses (code, user_id, used_at)
select code, used_by, coalesce(used_at, now()) from public.invites where used_by is not null
on conflict do nothing;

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

  insert into public.invite_uses (code, user_id) values (v_inv.code, v_uid);
  -- convite de uma pessoa fecha na hora; código único fecha quando chega no limite
  if (select count(*) from public.invite_uses where code = v_inv.code) >= v_inv.max_uses then
    update public.invites set used_by = v_uid, used_at = now() where code = v_inv.code;
  end if;

  if v_inv.event_id is not null then
    insert into public.event_rsvps (event_id, user_id) values (v_inv.event_id, v_uid) on conflict do nothing;
  end if;
  return null;
end $$;

-- Adm Master: cria UM código que vale pra várias pessoas
create or replace function public.create_shared_invite(p_max integer default 100, p_days integer default 30, p_label text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_code text;
  v_exp  timestamptz := now() + make_interval(days => p_days);
  v_label text := nullif(trim(coalesce(p_label, '')), '');
begin
  if not public.is_master(v_uid) then raise exception 'forbidden'; end if;
  if p_max is null or p_max < 2 or p_max > 1000 then raise exception 'invalid_count'; end if;
  if p_days is null or p_days < 1 or p_days > 90 then raise exception 'invalid_days'; end if;
  if v_label is not null and length(v_label) > 60 then raise exception 'label_too_long'; end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4) || '-' ||
                    substr(md5(random()::text || clock_timestamp()::text), 1, 4));
    begin
      insert into public.invites (code, kind, crew_id, created_by, expires_at, max_uses, label)
      values (v_code, 'app', null, v_uid, v_exp, p_max, v_label);
      return v_code;
    exception when unique_violation then null;
    end;
  end loop;
end $$;

-- Adm Master: todos os convites que gerei, com quem já usou (os usados ficam marcados)
create or replace function public.master_invites()
returns table (code text, label text, max_uses integer, uses integer, expires_at timestamptz,
               created_at timestamptz, users jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_master(public.require_profile()) then raise exception 'forbidden'; end if;
  return query
  select i.code, i.label, i.max_uses,
         (select count(*)::int from public.invite_uses u where u.code = i.code),
         i.expires_at, i.created_at,
         coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'at', u.used_at) order by u.used_at)
                     from public.invite_uses u join public.profiles p on p.id = u.user_id
                    where u.code = i.code), '[]'::jsonb)
    from public.invites i
   where i.created_by = public.current_uid() and i.kind = 'app'
   order by i.max_uses > 1 desc, i.created_at desc
   limit 400;
end $$;

revoke execute on function public.create_shared_invite(integer, integer, text), public.master_invites() from public, anonymous;
grant execute on function public.create_shared_invite(integer, integer, text), public.master_invites() to authenticated;

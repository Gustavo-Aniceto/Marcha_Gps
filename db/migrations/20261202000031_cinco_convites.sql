-- Marcha GPS — todo mundo começa com 5 convites; quem apoia ganha mais 5 (antes eram +3).
alter table public.profiles alter column invites_left set default 5;
update public.profiles set invites_left = greatest(invites_left, 5);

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
    update public.profiles set invites_left = invites_left + 5 where id = v_uid;
    insert into public.notifications (user_id, kind, topic, title, body, link)
    values (v_uid, 'apoio', 'social', 'Obrigado por apoiar o Marcha GPS!',
            'Você virou apoiador pra sempre: selo e moldura dourada no perfil e mais 5 convites.', '/apoie');
  end if;
end $$;
revoke all on function public.master_add_supporter(text) from public, anonymous;
grant execute on function public.master_add_supporter(text) to authenticated;

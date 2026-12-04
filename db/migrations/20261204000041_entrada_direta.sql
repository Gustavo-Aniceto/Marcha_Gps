-- Entrada direta: quem tem conta (convite do app) entra em qualquer equipe na hora e já é verificado.
-- Sem pedido pra aprovar, sem "2 membros confirmam que conhecem", sem check-in/foto.
-- O pedido (crew_join_requests) fica só como registro do histórico (status 'approved').
-- A privacidade continua nas escolhas de cada um: modo Fantasma, "só uma equipe", zonas privadas e bloqueio.

-- 1) Quem estava esperando aprovação ou verificação passa a valer agora (sem encher de notificação)
alter table public.crew_members disable trigger notify_verified;

insert into public.crew_members (crew_id, user_id, role, status, verified_at)
select r.crew_id, r.user_id, 'member', 'verified', now()
  from public.crew_join_requests r
 where r.status = 'pending'
on conflict (crew_id, user_id) do nothing;

update public.crew_join_requests set status = 'approved', decided_at = now() where status = 'pending';

update public.crew_members set status = 'verified', verified_at = coalesce(verified_at, now())
 where status = 'pending';

alter table public.crew_members enable trigger notify_verified;

-- 2) Entrar = entrar (mantém o nome request_join_crew pro app antigo em cache continuar funcionando)
create or replace function public.request_join_crew(p_crew uuid, p_message text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid text := public.require_profile();
  v_id  uuid;
  v_msg text := nullif(trim(coalesce(p_message, '')), '');
begin
  if not exists (select 1 from public.crews where id = p_crew and status = 'active') then
    raise exception 'crew_not_active';
  end if;
  if public.is_crew_member(p_crew, v_uid) then raise exception 'already_member'; end if;
  if v_msg is not null and length(v_msg) > 300 then raise exception 'message_too_long'; end if;

  insert into public.crew_members (crew_id, user_id, role, status, verified_at)
  values (p_crew, v_uid, 'member', 'verified', now());

  insert into public.crew_join_requests (crew_id, user_id, message, status, decided_at)
  values (p_crew, v_uid, v_msg, 'approved', now())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.join_crew(p_crew uuid)
returns uuid language sql security definer set search_path = public as $$
  select public.request_join_crew(p_crew, null)
$$;

-- 3) Avisos: a staff sabe quem entrou (sem botão de aprovar); pedidos antigos que viraram entrada avisam a pessoa
create or replace function public.trg_notify_join_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare a record; v_crew text; v_user text;
begin
  select name into v_crew from public.crews where id = new.crew_id;
  select username into v_user from public.profiles where id = new.user_id;
  if tg_op = 'INSERT' then
    for a in select user_id from public.crew_members
              where crew_id = new.crew_id and role in ('founder', 'admin', 'staff') and status = 'verified'
                and user_id <> new.user_id loop
      perform public.notify(a.user_id, 'pedido_entrar', 'equipes', '@' || v_user || ' entrou na ' || v_crew,
        coalesce(new.message, 'Mais um na equipe.'), '/equipe/' || new.crew_id);
    end loop;
  elsif new.status is distinct from old.status and new.status = 'approved' then
    perform public.notify(new.user_id, 'entrada_decidida', 'equipes',
      'Você entrou na ' || v_crew || '!',
      'Agora você vê a equipe no mapa e na Cena ao vivo.', '/equipe/' || new.crew_id);
  end if;
  return new;
end $$;

revoke execute on function public.join_crew(uuid) from public;
grant execute on function public.join_crew(uuid) to authenticated;

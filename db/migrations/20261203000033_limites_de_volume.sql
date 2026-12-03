-- Proteção contra spam e abuso: limite de volume por pessoa nas tabelas que aceitam INSERT direto.
-- Os textos já têm limite de tamanho (checks); aqui limitamos QUANTOS por hora/dia e quantos no total.

-- por hora e por dia: argumentos = coluna da pessoa, máximo por hora, máximo por dia
create or replace function public.enforce_rate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner text;
  v_hour int := tg_argv[1]::int;
  v_day int := tg_argv[2]::int;
  v_n int;
begin
  execute format('select ($1).%I::text', tg_argv[0]) into v_owner using new;
  if v_owner is null then
    return new;
  end if;
  execute format('select count(*) from public.%I where %I = $1 and created_at > now() - interval ''1 hour''', tg_table_name, tg_argv[0])
    into v_n using v_owner;
  if v_n >= v_hour then
    raise exception 'limite_de_envios' using hint = tg_table_name;
  end if;
  execute format('select count(*) from public.%I where %I = $1 and created_at > now() - interval ''1 day''', tg_table_name, tg_argv[0])
    into v_n using v_owner;
  if v_n >= v_day then
    raise exception 'limite_de_envios' using hint = tg_table_name;
  end if;
  return new;
end;
$$;

-- total guardado por pessoa: argumentos = coluna da pessoa, máximo no total
create or replace function public.enforce_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner text;
  v_n int;
begin
  execute format('select ($1).%I::text', tg_argv[0]) into v_owner using new;
  if v_owner is null then
    return new;
  end if;
  execute format('select count(*) from public.%I where %I = $1', tg_table_name, tg_argv[0]) into v_n using v_owner;
  if v_n >= tg_argv[1]::int then
    raise exception 'limite_de_itens' using hint = tg_table_name;
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_rate() from public, anonymous, authenticated;
revoke execute on function public.enforce_total() from public, anonymous, authenticated;

create trigger posts_rate before insert on public.posts
  for each row execute function public.enforce_rate('author_id', '20', '80');
create trigger post_comments_rate before insert on public.post_comments
  for each row execute function public.enforce_rate('author_id', '60', '300');
create trigger post_likes_rate before insert on public.post_likes
  for each row execute function public.enforce_rate('user_id', '200', '1000');
create trigger crew_requests_rate before insert on public.crew_requests
  for each row execute function public.enforce_rate('requester_id', '3', '5');
create trigger crew_join_requests_rate before insert on public.crew_join_requests
  for each row execute function public.enforce_rate('user_id', '10', '30');
create trigger event_rsvps_rate before insert on public.event_rsvps
  for each row execute function public.enforce_rate('user_id', '60', '300');

create trigger private_zones_total before insert on public.private_zones
  for each row execute function public.enforce_total('user_id', '20');
create trigger car_mods_total before insert on public.car_mods
  for each row execute function public.enforce_total('owner_id', '500');
create trigger car_expenses_total before insert on public.car_expenses
  for each row execute function public.enforce_total('owner_id', '3000');
create trigger car_dyno_total before insert on public.car_dyno
  for each row execute function public.enforce_total('owner_id', '200');

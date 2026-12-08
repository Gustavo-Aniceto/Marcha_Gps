-- Cuidados do carro: o aviso "está chegando a hora" não depende mais de abrir o app.
--  * maintenance_scan(uid): a conta de antes (check_my_maintenance), agora com a mensagem dizendo quanto falta;
--    uid nulo = todo mundo.
--  * trigger: salvou um km novo na ficha do carro -> avisa na hora (o push sai em até 1 minuto).
--  * check_all_maintenance(): o agendamento de hora em hora do marcha-gps-api chama (avisos por data, sem abrir o app).
create or replace function public.maintenance_scan(p_uid text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  r record; v_state text; n integer := 0;
  v_kmleft integer; v_dleft integer; v_kmthr integer; v_dthr integer;
  v_title text; v_body text; v_parts text[];
begin
  for r in
    select m.id, m.owner_id, m.title, m.notified, m.interval_km, m.interval_days, m.last_km, m.last_on,
           s.km as cur_km, c.make, c.model
      from public.car_maintenance m
      join public.cars c on c.id = m.car_id
      left join public.car_sheets s on s.car_id = m.car_id
     where p_uid is null or m.owner_id = p_uid
  loop
    v_state := public.maintenance_state(r.interval_km, r.interval_days, r.last_km, r.last_on, r.cur_km, current_date);
    if v_state in ('em_dia', 'sem_registro') then
      if r.notified is not null then update public.car_maintenance set notified = null where id = r.id; end if;
    elsif r.notified is distinct from v_state and coalesce(r.notified, '') <> 'vencida' then
      update public.car_maintenance set notified = v_state where id = r.id;
      v_kmleft := case when r.interval_km is not null and r.last_km is not null and r.cur_km is not null
                       then (r.last_km + r.interval_km) - r.cur_km end;
      v_dleft := case when r.interval_days is not null and r.last_on is not null
                      then (r.last_on + r.interval_days) - current_date end;
      v_kmthr := case when r.interval_km is not null then least(1000, greatest(300, round(r.interval_km * 0.1)::int)) end;
      v_dthr := case when r.interval_days is not null then least(30, greatest(7, round(r.interval_days * 0.1)::int)) end;
      v_parts := '{}';
      if v_state = 'vencida' then
        v_title := 'Venceu: ' || r.title;
        if v_kmleft is not null and v_kmleft <= 0 then v_parts := v_parts || ('passou ' || (-v_kmleft) || ' km'); end if;
        if v_dleft is not null and v_dleft <= 0 then v_parts := v_parts || ('há ' || (-v_dleft) || ' dias'); end if;
      else
        v_title := 'Está chegando a hora: ' || r.title;
        if v_kmleft is not null and v_kmleft > 0 and v_kmleft <= v_kmthr then v_parts := v_parts || ('faltam ' || v_kmleft || ' km'); end if;
        if v_dleft is not null and v_dleft > 0 and v_dleft <= v_dthr then v_parts := v_parts || ('faltam ' || v_dleft || ' dias'); end if;
      end if;
      v_body := array_to_string(v_parts, ' · ');
      v_body := concat_ws(' · ', nullif(v_body, ''), nullif(btrim(coalesce(r.make, '') || ' ' || coalesce(r.model, '')), ''), 'Garagem > Cuidados');
      insert into public.notifications (user_id, kind, topic, title, body, link)
      values (r.owner_id, 'manutencao', 'social', left(v_title, 120), left(v_body, 300), '/garagem');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.maintenance_scan(text) from public, anonymous, authenticated;

create or replace function public.check_my_maintenance()
returns integer language plpgsql security definer set search_path = public as $$
begin
  return public.maintenance_scan(public.require_profile());
end $$;
revoke all on function public.check_my_maintenance() from public, anonymous;
grant execute on function public.check_my_maintenance() to authenticated;

-- todo mundo (agendamento do Worker, usuário "importador")
create or replace function public.check_all_maintenance()
returns integer language sql security definer set search_path = public as $$
  select public.maintenance_scan(null);
$$;
revoke all on function public.check_all_maintenance() from public, anonymous, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'importador') then
    grant execute on function public.check_all_maintenance() to importador;
  end if;
end $$;

-- km novo salvo na ficha do carro: avisa na hora
create or replace function public.car_sheets_km_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.km is distinct from old.km then
    perform public.maintenance_scan(new.owner_id);
  end if;
  return new;
end $$;
revoke all on function public.car_sheets_km_notify() from public, anonymous, authenticated;
create trigger car_sheets_km_notify after insert or update of km on public.car_sheets
  for each row execute function public.car_sheets_km_notify();

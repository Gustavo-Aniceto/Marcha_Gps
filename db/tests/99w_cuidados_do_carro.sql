-- Cuidados do carro (manutenção): só do dono, estado por km/dias e avisos em_breve / vencida
begin;
\set a 'user_2cuidA000000000000000000'
\set b 'user_2cuidB000000000000000000'
insert into public.profiles (id, username) values (:'a', 'cuid.a'), (:'b', 'cuid.b');
set local role authenticated;
select t.login(:'a');
insert into public.cars (owner_id, make, model, ride_height_cm, suspension) values (public.current_uid(), 'Renault', 'Logan', 15, 'original') returning id as car \gset
insert into public.car_sheets (car_id, owner_id, km) values (:'car', public.current_uid(), 81000);
-- estado
select t.ok(public.maintenance_state(10000, 365, 70000, '2026-01-01', 81000, '2026-06-01') = 'vencida', 'passou do km: vencida');
select t.ok(public.maintenance_state(10000, 365, 75000, '2026-05-01', 81000, '2026-06-01') = 'em_dia', 'dentro do prazo: em dia');
select t.ok(public.maintenance_state(10000, 365, 71500, '2026-05-01', 81000, '2026-06-01') = 'em_breve', 'faltam 500 km: em breve');
select t.ok(public.maintenance_state(null, 365, null, '2025-06-20', 81000, '2026-06-01') = 'em_breve', 'faltam 19 dias: em breve');
select t.ok(public.maintenance_state(null, 365, null, '2025-05-01', 81000, '2026-06-01') = 'vencida', 'data passou: vencida');
select t.ok(public.maintenance_state(10000, 365, null, null, 81000, '2026-06-01') = 'sem_registro', 'sem registro nenhum');
-- itens
insert into public.car_maintenance (owner_id, car_id, kind, title, interval_km, interval_days, last_km, last_on)
  values (public.current_uid(), :'car', 'oleo', 'Óleo do motor', 10000, 365, 70500, current_date - 100) returning id as oleo \gset
insert into public.car_maintenance (owner_id, car_id, kind, title, interval_km, interval_days, last_km, last_on)
  values (public.current_uid(), :'car', 'bateria', 'Bateria 12V', null, 1095, null, current_date - 1090);
insert into public.car_maintenance (owner_id, car_id, kind, title, interval_km, last_km)
  values (public.current_uid(), :'car', 'pastilhas', 'Pastilhas de freio', 30000, 60000);
select t.throws(format($$ insert into public.car_maintenance (owner_id, car_id, kind, title, interval_km) values (public.current_uid(), %L, 'oleo', 'Óleo de novo', 5000) $$, :'car'), 'duplicate key');
select t.throws(format($$ insert into public.car_maintenance (owner_id, car_id, kind, title) values (public.current_uid(), %L, 'velas', 'Velas') $$, :'car'), 'check constraint');
select t.ok(public.check_my_maintenance() = 2, 'avisa óleo (vencida) e bateria (em breve)');
select t.ok((select notified = 'vencida' from public.car_maintenance where kind = 'oleo'), 'óleo marcado como vencida');
select t.ok((select count(*) = 2 from public.notifications where kind = 'manutencao'), 'duas notificações');
select t.ok(public.check_my_maintenance() = 0, 'não repete o mesmo aviso');
-- fez o óleo: zera e volta a valer
update public.car_maintenance set last_km = 81000, last_on = current_date, notified = null where id = :'oleo';
select t.ok(public.check_my_maintenance() = 0, 'em dia depois de trocar');
update public.car_sheets set km = 91500 where car_id = :'car';
select t.ok((select count(*) = 4 from public.notifications where kind = 'manutencao'), 'km novo avisa sozinho: óleo (81000+10000) e pastilhas (60000+30000) vencidas');
select t.ok((select body like 'passou 500 km%' from public.notifications where title = 'Venceu: Óleo do motor' order by created_at desc, id desc limit 1), 'diz quanto passou');
select t.ok((select body like 'passou 1500 km%' from public.notifications where title = 'Venceu: Pastilhas de freio'), 'diz quanto passou');
select t.ok(public.check_my_maintenance() = 0, 'e não repete ao abrir o app');
select t.ok((select jsonb_array_length(public.my_data_export()->'cuidados_do_carro') = 3), 'entra na exportação');
-- outro não vê nem mexe
select t.login(:'b');
select t.ok((select count(*) = 0 from public.car_maintenance), 'outro não vê');
select t.throws(format($$ insert into public.car_maintenance (owner_id, car_id, kind, title, interval_km) values (public.current_uid(), %L, 'discos', 'Discos', 60000) $$, :'car'), 'row-level security');
update public.car_maintenance set interval_km = 1000 where id = :'oleo';
select t.login(:'a');
select t.ok((select interval_km = 10000 from public.car_maintenance where id = :'oleo'), 'outro não altera');
-- agendamento: avisa quem nunca abriu o app (por data)
reset role;
update public.car_maintenance set last_on = current_date - 360, notified = null where kind = 'bateria';
update public.car_maintenance set interval_days = 365, last_on = current_date - 360 where kind = 'bateria';
select t.ok(public.check_all_maintenance() >= 1, 'agendamento acha item por data sem abrir o app');
select t.ok((select count(*) = 2 from public.notifications where title = 'Está chegando a hora: Bateria 12V' and body like 'faltam 5 dias%'), 'aviso da bateria diz quantos dias faltam');
rollback;

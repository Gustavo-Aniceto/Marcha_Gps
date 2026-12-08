-- Diagnóstico OBD: histórico só do dono, formato dos códigos, exportação
begin;
\set a 'user_2obdA00000000000000000000'
\set b 'user_2obdB00000000000000000000'
insert into public.profiles (id, username) values (:'a', 'obd.a'), (:'b', 'obd.b');
set local role authenticated;
select t.login(:'a');
insert into public.cars (owner_id, make, model, ride_height_cm, suspension) values (public.current_uid(), 'VW', 'Gol', 15, 'original') returning id as car \gset
insert into public.car_obd_scans (owner_id, car_id, mil, km, codes, pending, vin)
  values (public.current_uid(), :'car', true, 81000, '{P0133,P0300}', '{}', '9BWZZZ377VT004251');
select t.ok((select count(*) = 1 from public.car_obd_scans), 'dono grava e vê');
select t.throws(format($$ insert into public.car_obd_scans (owner_id, car_id, codes) values (public.current_uid(), %L, '{xyz}') $$, :'car'), 'check constraint');
select t.throws(format($$ insert into public.car_obd_scans (owner_id, car_id, codes) values (public.current_uid(), %L, '{P9999}') $$, :'car'), 'check constraint');
select t.throws(format($$ insert into public.car_obd_scans (owner_id, car_id, vin) values (public.current_uid(), %L, 'IOQ') $$, :'car'), 'check constraint');
select t.ok((select jsonb_array_length(public.my_data_export()->'diagnosticos_obd') = 1), 'entra na exportação');
select t.login(:'b');
select t.ok((select count(*) = 0 from public.car_obd_scans), 'outro não vê');
select t.throws(format($$ insert into public.car_obd_scans (owner_id, car_id, codes) values (public.current_uid(), %L, '{P0133}') $$, :'car'), 'row-level security');
delete from public.car_obd_scans;
select t.login(:'a');
select t.ok((select count(*) = 1 from public.car_obd_scans), 'outro não apaga');
delete from public.car_obd_scans;
select t.ok((select count(*) = 0 from public.car_obd_scans), 'dono apaga o próprio histórico');
rollback;

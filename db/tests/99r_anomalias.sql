-- Alerta de anomalias: só o importador executa; passou do limite avisa o master uma vez só.
begin;
select t.user('u_r_master', 'master.anom');
update public.profiles set is_master = true where id = 'u_r_master';
select t.user('u_r_ana', 'ana.anom');

set local role authenticated;
select t.login('u_r_ana');
select t.throws($$ select public.check_anomalies() $$, 'permission denied');
reset role;

-- sem pico, sem alerta
set local role importador;
select public.check_anomalies();
reset role;
select t.ok((select count(*) = 0 from public.notifications where user_id = 'u_r_master' and kind = 'saude'), 'sem pico, sem alerta');

-- 35 contas novas na última hora
insert into public.profiles (id, username) select 'u_r_x' || g, 'x_anom_' || g from generate_series(1, 35) g;

set local role importador;
select public.check_anomalies();
reset role;
select t.ok((select count(*) = 1 from public.notifications where user_id = 'u_r_master' and kind = 'saude' and title like 'Muitas contas%'), 'pico de contas avisa o master');

set local role importador;
select public.check_anomalies();
reset role;
select t.ok((select count(*) = 1 from public.notifications where user_id = 'u_r_master' and kind = 'saude' and title like 'Muitas contas%'), 'o mesmo alerta não repete em seguida');
rollback;

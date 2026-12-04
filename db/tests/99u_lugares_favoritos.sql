-- Lugares favoritos / checkpoints: só do dono
begin;
\set a 'user_2favA000000000000000000'
\set b 'user_2favB000000000000000000'
insert into public.profiles (id, username) values (:'a', 'fav.a'), (:'b', 'fav.b');
set local role authenticated;
select t.login(:'a');
insert into public.saved_places (owner_id, name, detail, lat, lon, kind) values (:'a', 'Posto do rolê', 'Av. Faria Lima', -23.58, -46.68, 'role') returning id as pid \gset
select t.ok((select count(*) = 1 from public.saved_places), 'dono vê o lugar');
update public.saved_places set kind = 'destino', name = 'Casa do Zé' where id = :'pid';
select t.ok((select kind = 'destino' and name = 'Casa do Zé' from public.saved_places where id = :'pid'), 'muda nome e tipo');
select t.throws(format($$ update public.saved_places set lat = 0 where id = %L $$, :'pid'), 'permission denied');
select t.throws($$ insert into public.saved_places (owner_id, name, lat, lon, kind) values (public.current_uid(), 'x', 0, 0, 'outro') $$, 'check constraint');
select t.throws(format($$ insert into public.saved_places (owner_id, name, lat, lon) values (%L, 'roubo', 0, 0) $$, :'b'), 'row-level security');
insert into public.saved_places (owner_id, name, lat, lon, kind) values (:'a', 'Minha casa', -23.5, -46.6, 'casa');
insert into public.saved_places (owner_id, name, lat, lon, kind) values (:'a', 'Casa nova', -23.6, -46.7, 'casa');
select t.ok((select count(*) = 1 and min(name) = 'Casa nova' from public.saved_places where kind = 'casa'), 'só uma casa: a nova troca a antiga');
insert into public.saved_places (owner_id, name, lat, lon, kind) values (:'a', 'Firma', -23.5, -46.6, 'trabalho');
update public.saved_places set kind = 'trabalho' where name = 'Casa nova';
select t.ok((select count(*) = 1 and min(name) = 'Casa nova' from public.saved_places where kind = 'trabalho'), 'trocar o tipo pra trabalho também troca o anterior');
select t.ok((select count(*) = 0 from public.saved_places where kind = 'casa'), 'sem casa depois da troca');
delete from public.saved_places where kind in ('casa', 'trabalho');
select t.login(:'b');
select t.ok((select count(*) = 0 from public.saved_places), 'outro não vê');
delete from public.saved_places where id = :'pid';
select t.login(:'a');
select t.ok((select count(*) = 1 from public.saved_places), 'outro não apaga');
select t.ok((select jsonb_array_length(public.my_data_export()->'lugares_salvos') = 1), 'entra na exportação');
delete from public.saved_places where id = :'pid';
select t.ok((select count(*) = 0 from public.saved_places), 'dono apaga');
rollback;

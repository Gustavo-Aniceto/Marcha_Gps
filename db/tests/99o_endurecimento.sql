-- Endurecimento: anônimo não confere convite, fotos do carro só da própria pessoa e até 3
begin;
select t.user('u_h_ana', 'ana.hard');
select t.user('u_h_beto', 'beto.hard');

set local role anonymous;
select t.throws($$ select * from public.check_invite('AAAA-BBBB') $$, 'permission denied');
reset role;

set local role authenticated;
select t.login('u_h_ana');
insert into public.cars (owner_id, make, model, year, color, body_type, photo_paths)
  values ('u_h_ana', 'VW', 'Gol', 2000, '#112233', 'hatch', array['car/u_h_ana/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg']);
select t.ok((select count(*) = 1 from public.cars where owner_id = 'u_h_ana'), 'foto da própria pessoa entra');
select t.throws($$ insert into public.cars (owner_id, make, model, year, color, body_type, photo_paths)
  values ('u_h_ana', 'VW', 'Fusca', 1970, '#112233', 'hatch', array['car/u_h_beto/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.jpg']) $$, 'photo_key_invalida');
select t.throws($$ update public.cars set photo_paths = array['qualquer coisa'] where owner_id = 'u_h_ana' $$, 'photo_key_invalida');
select t.throws($$ update public.cars set photo_paths = array_fill('car/u_h_ana/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg'::text, array[4]) where owner_id = 'u_h_ana' $$, 'photo_paths_demais');
update public.cars set color = '#445566' where owner_id = 'u_h_ana';
select t.ok((select color = '#445566' from public.cars where owner_id = 'u_h_ana'), 'editar outras colunas continua livre');
rollback;

-- Apoiadores: só o master libera, selo no perfil, +5 convites uma vez, mural só de quem quer, cascata ao apagar conta
begin;
select t.user('u_a_master', 'master.apoio');
update public.profiles set is_master = true where id = 'u_a_master';
select t.user('u_a_ana', 'ana.apoio');
select t.user('u_a_beto', 'beto.apoio');
select t.ok((select invites_left = 5 from public.profiles where id = 'u_a_beto'), 'conta nova já começa com 5 convites');
update public.profiles set invites_left = 2 where id = 'u_a_ana';

set local role authenticated;
select t.login('u_a_beto');
select t.throws($$ select public.master_add_supporter('ana.apoio') $$, 'forbidden');
select t.throws($$ insert into public.supporters (user_id) values ('u_a_beto') $$, 'permission denied');
select t.ok((select supporter = false from public.public_profile('ana.apoio')), 'ana ainda não tem selo');

select t.login('u_a_master');
select t.throws($$ select public.master_add_supporter('ninguem.assim') $$, 'not_found');
select public.master_add_supporter('ana.apoio');
select public.master_add_supporter('ana.apoio');
reset role;
select t.ok((select invites_left = 7 from public.profiles where id = 'u_a_ana'), 'ganhou +5 convites uma vez só');
select t.ok((select count(*) = 1 from public.notifications where user_id = 'u_a_ana' and kind = 'apoio'), 'ana foi avisada uma vez');
set local role authenticated;
select t.login('u_a_master');

select t.login('u_a_beto');
select t.ok((select supporter from public.public_profile('ana.apoio')), 'selo aparece no perfil pra todo mundo');
select t.ok((select count(*) = 1 and bool_and(username = 'ana.apoio') from public.supporters_wall()), 'mural mostra a ana');
select t.ok((select count(*) = 0 from public.supporters), 'beto não lê a tabela dos outros');
select t.throws($$ select public.set_wall_visibility(false) $$, 'not_found');

select t.login('u_a_ana');
select t.ok((select show_in_wall from public.my_supporter()), 'ana vê o próprio apoio');
select public.set_wall_visibility(false);
select t.ok((select count(*) = 0 from public.supporters_wall()), 'saiu do mural');
select t.ok((select supporter from public.public_profile('ana.apoio')), 'selo continua mesmo fora do mural');
select t.ok((public.my_data_export() -> 'apoiador' ->> 'aparece_no_mural') = 'false', 'entra no baixar meus dados');

select t.login('u_a_master');
select public.master_remove_supporter('ana.apoio');
select t.throws($$ select public.master_remove_supporter('ana.apoio') $$, 'not_found');
select t.ok((select supporter = false from public.public_profile('ana.apoio')), 'selo removido');
select public.master_add_supporter('ana.apoio');
reset role;
select t.ok((select invites_left = 12 from public.profiles where id = 'u_a_ana'), 'refazer o selo depois de remover dá os convites de novo (decisão do master)');
rollback;

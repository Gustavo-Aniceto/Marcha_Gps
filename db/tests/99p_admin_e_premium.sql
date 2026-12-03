-- Admin e premium: quem não é master não usa o painel, não escreve em supporters
-- e não enxerga dados de outra pessoa trocando o id.
begin;
select t.user('u_p_ana', 'ana.prem');
select t.user('u_p_beto', 'beto.prem');

set local role authenticated;
select t.login('u_p_ana');

-- funções do painel admin recusam quem não é master
select t.throws($$ select public.master_stats() $$, 'forbidden');
select t.throws($$ select * from public.master_reports('abertas') $$, 'forbidden');
select t.throws($$ select * from public.master_founder_codes() $$, 'forbidden');
select t.throws($$ select public.create_invites_batch(5, 7) $$, 'forbidden');
select t.throws($$ select public.master_add_supporter('beto.prem') $$, 'forbidden');
select t.throws($$ select public.master_remove_supporter('beto.prem') $$, 'forbidden');
select t.ok(public.master_feedback_count() = 0, 'contador de feedback do admin vem 0 pra quem não é master');

-- premium sem pagar: não há como escrever em supporters
select t.throws($$ insert into public.supporters (user_id) values ('u_p_ana') $$, 'permission denied');
select t.throws($$ update public.supporters set user_id = 'u_p_ana' $$, 'permission denied');
select t.throws($$ delete from public.supporters $$, 'permission denied');

-- dados de outra pessoa: Ana só enxerga a própria linha de supporters
select t.ok((select count(*) = 0 from public.supporters where user_id = 'u_p_beto'), 'não vê supporter alheio');
rollback;

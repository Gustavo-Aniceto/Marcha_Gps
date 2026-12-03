-- Limites de volume: passou do teto por hora/dia ou no total, o banco recusa; outra pessoa não é afetada.
begin;
select t.user('u_q_ana', 'ana.limite');
select t.user('u_q_beto', 'beto.limite');

set local role authenticated;
select t.login('u_q_ana');

-- comentários: 60 por hora
insert into public.posts (author_id, body) values ('u_q_ana', 'post base');
select t.ok((select count(*) = 1 from public.posts where author_id = 'u_q_ana'), 'post normal entra');
insert into public.post_comments (post_id, author_id, body)
  select (select id from public.posts where author_id = 'u_q_ana' limit 1), 'u_q_ana', 'c' || g from generate_series(1, 60) g;
select t.throws($$ insert into public.post_comments (post_id, author_id, body)
  values ((select id from public.posts where author_id = 'u_q_ana' limit 1), 'u_q_ana', 'um a mais') $$, 'limite_de_envios');

-- total de zonas privadas: 20
insert into public.private_zones (user_id, label, lat, lon, radius_m)
  select 'u_q_ana', 'z' || g, -23.5, -46.6, 500 from generate_series(1, 20) g;
select t.throws($$ insert into public.private_zones (user_id, label, lat, lon, radius_m) values ('u_q_ana', 'z21', -23.5, -46.6, 500) $$, 'limite_de_itens');

-- outra pessoa continua livre
select t.login('u_q_beto');
insert into public.posts (author_id, body) values ('u_q_beto', 'post do beto');
select t.ok((select count(*) = 1 from public.posts where author_id = 'u_q_beto'), 'o limite é por pessoa');
rollback;

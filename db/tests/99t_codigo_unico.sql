-- Código único de campanha (vários usos) + visibilidade padrão na Cena
begin;
\set master 'user_2masterU000000000000000'
\set u1 'user_2u1U00000000000000000000'
\set u2 'user_2u2U00000000000000000000'
\set u3 'user_2u3U00000000000000000000'
insert into public.profiles (id, username, is_master) values (:'master', 'adm.u', true);
set local role authenticated;
select t.login(:'master');
select t.throws($$ select public.create_shared_invite(1, 30, 'x') $$, 'invalid_count');
select public.create_shared_invite(2, 30, 'Instagram') as code \gset
select t.login(:'u1'); select public.redeem_invite(:'code', 'pessoa.um');
select t.ok((select visibility from public.my_profile()) = 'scene', 'conta nova já aparece na Cena ao vivo');
select t.throws(format($$ select public.redeem_invite(%L, 'outro') $$, :'code'), 'already_registered');
select t.login(:'u2'); select public.redeem_invite(:'code', 'pessoa.dois');
select t.login(:'u3');
select t.throws(format($$ select public.redeem_invite(%L, 'pessoa.tres') $$, :'code'), 'invite_used');
select t.login(:'master');
select t.ok((select uses = 2 and max_uses = 2 and label = 'Instagram' and jsonb_array_length(users) = 2 from public.master_invites() where code = :'code'), 'master vê quem usou');
select t.login(:'u1');
select t.throws($$ select public.master_invites() $$, 'forbidden');
select t.throws($$ select public.create_shared_invite(5, 30, null) $$, 'forbidden');
rollback;

-- Fundador gera convites sem limite; membro comum continua gastando os dele
begin;
select t.crew('Equipe Ilimitada') as crew \gset
select t.user('u_il_fund', 'fund.ilimitado', :'crew', 'verified', 'founder');
select t.user('u_il_memb', 'memb.ilimitado', :'crew');
update public.profiles set invites_left = 0 where id = 'u_il_fund';
update public.profiles set invites_left = 1 where id = 'u_il_memb';
set local role authenticated;
select t.login('u_il_fund');
select public.create_invite('app') from generate_series(1, 40);
select t.ok((select count(*) = 40 from public.invites where created_by = 'u_il_fund'), 'fundador com 0 convites ainda gera 40');
select t.ok(public.unlimited_invites(), 'fundador: ilimitado');
select t.throws($$ select public.create_invite('founder') $$, 'forbidden');
select t.login('u_il_memb');
select t.ok(not public.unlimited_invites(), 'membro: não é ilimitado');
select public.create_invite('app');
select t.throws($$ select public.create_invite('app') $$, 'no_invites_left');
rollback;

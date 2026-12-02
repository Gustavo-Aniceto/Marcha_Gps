-- SOS (pras equipes, com bloqueio e limite), convites (master em lote, fundador 30), números da equipe e tutorial
begin;
select t.crew('Equipe SOS') as crew \gset
select t.crew('Outra Equipe') as outra \gset
select t.user('u_sos_pede', 'pede.ajuda', :'crew');
select t.user('u_sos_amigo', 'amigo.sos', :'crew');
select t.user('u_sos_fund', 'fund.sos', :'crew', 'verified', 'founder');
select t.user('u_sos_pend', 'pendente.sos', :'crew', 'pending');
select t.user('u_sos_bloq', 'bloqueado.sos', :'crew');
select t.user('u_sos_fora', 'fora.sos', :'outra');
select t.user('u_sos_sozinho', 'sozinho.sos');
select t.user('u_master_x', 'master.x');
update public.profiles set is_master = true where id = 'u_master_x';
insert into public.user_blocks (blocker_id, blocked_id) values ('u_sos_pede', 'u_sos_bloq');

set local role authenticated;
-- sem equipe não dá pra pedir (ninguém receberia)
select t.login('u_sos_sozinho');
select t.throws($$ select public.send_sos('quebrou', -23.5, -46.6) $$, 'sos_sem_equipe');
select t.throws($$ select public.send_sos('nada', -23.5, -46.6) $$, 'invalid_kind');

select t.login('u_sos_pede');
select public.send_sos('batida', -23.5, -46.6, 'Bati na Marginal') as sos \gset
select t.ok(public.send_sos('quebrou', -23.51, -46.61) = :'sos', 'pedido aberto é atualizado, não duplica');
reset role;
select t.ok((select count(*) = 2 from public.notifications where kind = 'sos' and link = '/sos/' || :'sos'),
            'avisa só os verificados da equipe (sem pendente, sem bloqueado, sem outra equipe), uma vez só');
select t.ok((select count(*) = 0 from public.notifications where kind = 'sos' and user_id in ('u_sos_bloq', 'u_sos_pend', 'u_sos_fora')),
            'bloqueado, pendente e de fora não recebem');
select t.ok((select lat = -23.51 and kind = 'quebrou' and message = 'Bati na Marginal' from public.sos_alerts where id = :'sos'),
            'posição e tipo atualizados, recado mantido');
set local role authenticated;

-- quem é da equipe vê e vai ajudar; quem é de fora não vê
select t.login('u_sos_amigo');
select t.ok((select count(*) = 1 from public.sos_feed() where id = :'sos'), 'amigo vê o SOS');
select public.sos_going(:'sos');
select public.sos_going(:'sos');
select t.ok((select going = array['amigo.sos'] from public.sos_detail(:'sos')), 'aparece quem está indo (uma vez)');
select t.throws($$ select public.resolve_sos('$$ || :'sos' || $$') $$, 'forbidden');
select t.login('u_sos_fora');
select t.ok((select count(*) = 0 from public.sos_feed()), 'de fora não vê');
select t.throws($$ select * from public.sos_detail('$$ || :'sos' || $$') $$, 'forbidden');
select t.ok((select count(*) = 0 from public.sos_alerts), 'tabela não é legível direto por quem não pediu');
select t.login('u_sos_bloq');
select t.ok((select count(*) = 0 from public.sos_feed()), 'bloqueado não vê a posição');

-- fundador encerra; quem recebeu é avisado
select t.login('u_sos_fund');
select public.resolve_sos(:'sos');
select t.ok((select count(*) = 0 from public.sos_feed()), 'encerrado some da lista');
select t.ok((select resolved_at is not null from public.sos_detail(:'sos')), 'detalhe mostra encerrado');
reset role;
select t.ok((select count(*) = 1 from public.notifications where user_id = 'u_sos_pede' and title like '%está indo%'),
            'quem pediu soube que o amigo estava indo');
select t.ok((select count(*) = 1 from public.notifications where title like 'Tudo certo com @pede.ajuda'),
            'quem recebeu soube que acabou (menos quem encerrou)');
set local role authenticated;

-- limite: no máximo 5 pedidos por dia
select t.login('u_sos_pede');
select public.resolve_sos(public.send_sos('ajuda', -23.5, -46.6));
select public.resolve_sos(public.send_sos('ajuda', -23.5, -46.6));
select public.resolve_sos(public.send_sos('ajuda', -23.5, -46.6));
select public.resolve_sos(public.send_sos('ajuda', -23.5, -46.6));
select t.throws($$ select public.send_sos('ajuda', -23.5, -46.6) $$, 'sos_limite');

-- números da equipe: só fundador/admin dela (ou master)
select t.login('u_sos_fund');
select t.ok((public.crew_stats(:'crew') -> 'members' ->> 'verified')::int = 4, 'fundador vê os números da equipe');
select t.throws($$ select public.crew_stats('$$ || :'outra' || $$') $$, 'forbidden');
select t.login('u_sos_amigo');
select t.throws($$ select public.crew_stats('$$ || :'crew' || $$') $$, 'forbidden');

-- convites: master gera em lote; quem não é master não
select t.login('u_master_x');
select t.ok((select count(*) = 20 from public.create_invites_batch(20, 30)), 'master gera 20 de uma vez');
select t.throws($$ select * from public.create_invites_batch(101) $$, 'invalid_count');
select t.login('u_sos_fund');
select t.throws($$ select * from public.create_invites_batch(5) $$, 'forbidden');

-- tutorial: novo começa sem; marca como feito
select t.ok((select not tutorial_done from public.my_profile()), 'perfil novo ainda não fez o tutorial');
select public.mark_tutorial_done();
select t.ok((select tutorial_done from public.my_profile()), 'tutorial marcado');
reset role;
select t.ok((select count(*) = 20 from public.invites where created_by = 'u_master_x' and expires_at > now() + interval '29 days'),
            'convites do lote valem 30 dias');
rollback;

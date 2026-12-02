-- Sugestões e dúvidas: só o dono lê as próprias, limite diário, caixa e resposta do Adm Master
begin;
select t.user('u_s_master', 'master.sug');
update public.profiles set is_master = true where id = 'u_s_master';
select t.user('u_s_ana', 'ana.sug');
select t.user('u_s_beto', 'beto.sug');

set local role authenticated;
select t.login('u_s_ana');

select public.send_feedback('sugestao', '  Dava pra ter filtro de eventos por cidade  ') as m1 \gset
select t.ok((select body = 'Dava pra ter filtro de eventos por cidade' and status = 'novo' from public.my_feedback() where id = :'m1'), 'ana manda e vê a própria mensagem (texto aparado)');
select t.throws($$ select public.send_feedback('sugestao', 'oi') $$, 'invalid_body');
select t.throws($$ select public.send_feedback('sugestao', repeat('a', 1001)) $$, 'invalid_body');
select t.throws($$ select public.send_feedback('reclamacao', 'texto grande o bastante') $$, 'invalid_kind');
select t.throws($$ insert into public.feedback_messages (user_id, kind, body) values ('u_s_ana', 'duvida', 'direto na tabela') $$, 'permission denied');
select t.throws($$ update public.feedback_messages set status = 'respondido' $$, 'permission denied');

-- só o dono enxerga
select t.login('u_s_beto');
select t.ok((select count(*) = 0 from public.feedback_messages), 'beto não lê a mensagem da ana');
select t.ok((select count(*) = 0 from public.my_feedback()), 'beto não vê a mensagem da ana em my_feedback');
select t.throws($$ select * from public.master_feedback() $$, 'forbidden');
select t.throws(format($$ select public.reply_feedback(%L, 'oi') $$, :'m1'), 'forbidden');
select t.throws(format($$ select public.set_feedback_status(%L, 'arquivado') $$, :'m1'), 'forbidden');
select t.ok(public.master_feedback_count() = 0, 'contador é zero pra quem não é master');

-- o master é avisado, vê a caixa e responde
select t.login('u_s_master');
select t.ok((select count(*) = 1 from public.notifications where user_id = 'u_s_master' and kind = 'mensagem' and link = '/mensagens'), 'master recebeu o aviso');
select t.ok((select count(*) = 1 and bool_and(username = 'ana.sug') from public.master_feedback('open')), 'caixa mostra a mensagem com o @');
select t.ok(public.master_feedback_count() = 1, 'contador = 1');
select public.set_feedback_status(:'m1', 'visto');
select t.ok((select status = 'visto' from public.master_feedback('open')), 'marcou como vista e continua na caixa');
select t.throws(format($$ select public.reply_feedback(%L, '   ') $$, :'m1'), 'invalid_body');
select public.reply_feedback(:'m1', 'Boa ideia, anotei!');
select t.ok((select count(*) = 0 from public.master_feedback('open')) and (select count(*) = 1 from public.master_feedback('done')), 'respondida sai da caixa aberta');
select t.ok(public.master_feedback_count() = 0, 'contador zerou');
select t.throws($$ select public.reply_feedback(gen_random_uuid(), 'oi') $$, 'not_found');

-- a ana vê a resposta e recebe a notificação (mesmo com notificação social desligada)
select t.login('u_s_ana');
select t.ok((select reply = 'Boa ideia, anotei!' and status = 'respondido' and replied_at is not null from public.my_feedback() where id = :'m1'), 'ana vê a resposta');
select t.ok((select count(*) = 1 from public.my_notifications() where kind = 'resposta' and link = '/fale-conosco'), 'ana foi notificada');

-- limite: 5 por dia
select public.send_feedback('duvida', 'Como eu troco o carro do mapa?');
select public.send_feedback('problema', 'O mapa travou ontem à noite');
select public.send_feedback('elogio', 'App muito bom, parabéns!');
select public.send_feedback('duvida', 'Dá pra ter duas equipes mesmo?');
select t.throws($$ select public.send_feedback('sugestao', 'sexta mensagem do dia') $$, 'limite_diario');
select t.ok(jsonb_array_length(public.my_data_export() -> 'mensagens_enviadas') = 5, 'export inclui as mensagens');

-- arquivar
select t.login('u_s_master');
select public.set_feedback_status((select id from public.master_feedback('open') order by created_at limit 1), 'arquivado');
select t.ok((select count(*) = 1 from public.master_feedback('archived')), 'arquivada sai da caixa e vai pra aba de arquivadas');
select t.throws(format($$ select public.set_feedback_status(%L, 'respondido') $$, :'m1'), 'invalid_status');

-- apagar a conta leva as mensagens junto
reset role;
delete from public.profiles where id = 'u_s_ana';
select t.ok((select count(*) = 0 from public.feedback_messages), 'mensagens saem com a conta');
rollback;

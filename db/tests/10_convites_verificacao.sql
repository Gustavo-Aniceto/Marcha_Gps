-- Convites, pedido de equipe, aprovação do Adm Master e verificação dos membros
begin;

\set master  'user_2master000000000000000a'
\set founder 'user_2founder00000000000000f'
\set a       '00000000-0000-0000-0000-0000000000a1'
\set b       '00000000-0000-0000-0000-0000000000b1'
\set n       '00000000-0000-0000-0000-0000000000c1'
\set out     '00000000-0000-0000-0000-0000000000d1'

-- o primeiro Adm Master é criado na mão (ver README)
insert into public.profiles (id, username, is_master) values (:'master', 'adm.master', true);

set local role authenticated;

-- sem perfil não dá pra fazer nada
select t.login(:'out');
select t.throws($$ select public.create_report('lombada', -23.55, -46.63) $$, 'no_profile');
select t.throws($$ select public.create_invite('founder') $$, 'no_profile');

-- Adm Master gera convite de fundador
select t.login(:'master');
select public.create_invite('founder') as code_founder \gset
select t.ok(:'code_founder' ~ '^[0-9A-F]{4}-[0-9A-F]{4}$', 'formato do código');

-- o fundador entra
select t.login(:'founder');
select t.ok(public.redeem_invite(:'code_founder', 'Founder.LF') is null, 'convite de fundador não tem equipe');
select t.ok((select username from public.profiles where id = public.current_uid()) = 'founder.lf', 'username em minúsculo');
select t.throws(format($$ select public.redeem_invite(%L, 'x123') $$, :'code_founder'), 'invite_used');
-- outra pessoa (sem conta ainda) também não consegue usar o mesmo código de fundador
select t.login('user_2outrofundador0000000000');
select t.throws(format($$ select public.redeem_invite(%L, 'outro.fundador') $$, :'code_founder'), 'invite_used');
select t.ok((select status from public.check_invite(:'code_founder')) = 'usado', 'conferência antes do login diz usado');
select t.login(:'founder');
-- membro comum não cria convite de fundador
select t.throws($$ select public.create_invite('founder') $$, 'forbidden');

-- pede a equipe
insert into public.crew_requests (requester_id, name, city_id, instagram, member_count, accepts_video_call)
values (public.current_uid(), 'Low Família', 'guarulhos', '@lowfamilia', 14, true);
select id as req from public.crew_requests \gset
-- não dá pra pedir já aprovado
select t.throws($$ insert into public.crew_requests (requester_id, name, city_id, member_count, status)
                   values (public.current_uid(), 'Fake', 'sao_paulo', 3, 'approved') $$, 'row-level security');
-- só o Adm Master aprova
select t.throws(format($$ select public.review_crew_request(%L, 'approved') $$, :'req'), 'forbidden');

select t.login(:'master');
select public.review_crew_request(:'req', 'approved', 'Instagram ok, chamada feita') as crew \gset
select t.throws(format($$ select public.review_crew_request(%L, 'rejected') $$, :'req'), 'already_reviewed');

select t.login(:'founder');
select t.ok(public.is_crew_admin(:'crew'), 'fundador vira admin verificado');
select t.ok((select invites_left from public.my_profile()) = 30, 'fundador começa com 30 convites');

-- convites da equipe
select public.create_invite('app') as code_a \gset
select public.create_invite('app') as code_b \gset
select public.create_invite('app') as code_n \gset
select t.ok((select invites_left from public.my_profile()) = 30, 'fundador não gasta convite (ilimitado)');
select t.ok(public.unlimited_invites(), 'fundador tem convites ilimitados');
select t.throws(format($$ select public.redeem_invite(%L, 'eu.mesmo') $$, :'code_a'), 'own_invite');

select t.login(:'a');  select public.redeem_invite(:'code_a', 'membro.a');
select t.login(:'b');  select public.redeem_invite(:'code_b', 'membro.b');
select t.login(:'n');  select public.redeem_invite(:'code_n', 'novato.n');
select t.throws(format($$ select public.redeem_invite(%L, 'outro') $$, :'code_n'), 'invite_used');

-- o convite só dá acesso ao app: ninguém entrou na equipe ainda
select t.ok(not public.is_crew_member(:'crew'), 'convite não coloca ninguém na equipe');

-- entrar é direto: o convite do app basta; cada um entra na equipe na hora e já fica verificado
select t.login(:'a');  select public.request_join_crew(:'crew', 'sou do Gol branco') as jr_a \gset
select t.ok(public.is_crew_member(:'crew'), 'entrou direto, sem aprovação');
select t.ok((select status from public.crew_members where crew_id = :'crew' and user_id = public.current_uid()) = 'verified', 'já entra verificado');
select t.ok(public.is_verified_anywhere(), 'verificado sem confirmação, foto nem check-in');
select t.throws(format($$ select public.request_join_crew(%L) $$, :'crew'), 'already_member');
select t.ok((select ((public.crew_page(:'crew'))->>'my_request') = 'approved'), 'o registro da entrada fica como aprovado');
select t.ok((select (public.crew_page(:'crew'))->'join_requests' = 'null'::jsonb), 'quem não é admin não vê os pedidos');
select t.login(:'b');  select public.join_crew(:'crew');
select t.ok((select count(*) from public.crew_join_requests) = 1, 'cada um vê só o próprio registro');
select t.ok(public.is_verified_anywhere(), 'B também verificado');
select t.login(:'n');  select public.join_crew(:'crew');

select t.login(:'founder');
select t.ok((select count(*) from public.my_crews_join_requests()) = 0, 'nada esperando aprovação');
select t.ok((select count(*) from public.my_notifications() where kind = 'pedido_entrar') = 3, 'fundador é avisado de quem entrou');
select t.ok((select count(*) from public.crew_members where crew_id = :'crew' and status = 'verified') = 4, 'todos verificados');

-- quem é de fora não confirma
select t.login(:'out');
select t.throws(format($$ select public.vouch_member(%L, %L) $$, :'crew', :'n'), 'no_profile');

-- membros vêem a equipe; convites só quem criou
select t.login(:'n');
select t.ok((select count(*) from public.crew_members where crew_id = :'crew') = 4, 'pendente vê a lista da equipe');
select t.ok((select count(*) from public.invites) = 0, 'não vê convites dos outros');

-- fundador: sem limite de quantidade, só a trava de 200 por dia
select t.login(:'founder');
select public.create_invite('app') from generate_series(1, 197);
select t.throws(format($$ select public.create_invite('app') $$), 'invite_rate');

-- tema: só admin
select public.set_crew_theme(:'crew', '#3fa0ff', 'redondo');
select t.ok((select color from public.crews where id = :'crew') = '#3FA0FF', 'tema salvo');
select t.throws(format($$ select public.set_crew_theme(%L, 'azul', 'reto') $$, :'crew'), 'check constraint');
select t.login(:'a');
select t.throws(format($$ select public.set_crew_theme(%L, '#000000', 'reto') $$, :'crew'), 'forbidden');

-- fundador promove A a admin; A não promove ninguém
select t.login(:'founder');
select public.set_member_role(:'crew', :'a', 'admin');
select t.login(:'a');
select t.ok(public.is_crew_admin(:'crew'), 'A virou admin');
select t.throws(format($$ select public.set_member_role(%L, %L, 'admin') $$, :'crew', :'b'), 'forbidden');

-- visitante (anonymous) não chama nada
reset role;
set local role anonymous;
select t.throws($$ select public.visible_cars() $$, 'permission denied');
select t.throws($$ select * from public.profiles $$, 'permission denied');

rollback;

-- Minijogos: só o melhor resultado fica; ranking da equipe/geral sem bloqueados; valores impossíveis são recusados.
begin;
select t.crew('Equipe jogos') as cj \gset
select t.crew('Outra equipe jogos') as co \gset
select t.user('u_j_ana', 'ana.jogos', :'cj');
select t.user('u_j_bia', 'bia.jogos', :'cj');
select t.user('u_j_caio', 'caio.jogos', :'co');
select t.user('u_j_bloq', 'bloq.jogos', :'cj');
select t.user('u_j_sem', 'sem.equipe.jogos');
select t.user('u_j_piso', 'piso.jogos');
insert into public.user_blocks (blocker_id, blocked_id) values ('u_j_ana', 'u_j_bloq');

set local role authenticated;
select t.login('u_j_ana');
select t.throws($$ select public.submit_game_score('arrancada', 3000) $$, 'pontuacao_invalida');
select t.throws($$ select public.submit_game_score('arrancada', 7999) $$, 'pontuacao_invalida');
select t.throws($$ select public.submit_game_score('arrancada', 99999999) $$, 'pontuacao_invalida');
select t.throws($$ select public.submit_game_score('drift', 999999) $$, 'pontuacao_invalida');
select t.throws($$ select public.submit_game_score('drift', -5) $$, 'pontuacao_invalida');
select t.throws($$ select public.submit_game_score('corrida', 100) $$, 'jogo_invalido');
select t.throws($$ insert into public.game_best (owner_id, game, best) values ('u_j_ana', 'drift', 1) $$, 'permission denied');
select t.throws($$ select public.game_leaderboard('drift', 'mundo') $$, 'escopo_invalido');

-- arrancada: menor tempo é o melhor; pior tempo não troca o melhor
select t.ok((public.submit_game_score('arrancada', 12000) ->> 'is_best')::boolean, 'primeiro tempo é o melhor');
select t.ok((public.submit_game_score('arrancada', 11000) ->> 'is_best')::boolean, 'tempo menor vira o melhor');
select t.ok(not (public.submit_game_score('arrancada', 13000) ->> 'is_best')::boolean, 'tempo maior não vira');
select t.ok((select best = 11000 and plays = 3 from public.game_best where owner_id = 'u_j_ana' and game = 'arrancada'), 'guarda só o melhor e conta as partidas');
-- drift: maior é o melhor; zero não registra
select t.ok((public.submit_game_score('drift', 5000) ->> 'is_best')::boolean, 'drift primeiro');
select t.ok(not (public.submit_game_score('drift', 100) ->> 'is_best')::boolean, 'drift menor não vira');
select public.submit_game_score('drift', 0);
select t.ok((select best = 5000 and plays = 2 from public.game_best where owner_id = 'u_j_ana' and game = 'drift'), 'drift zero não conta');

select t.login('u_j_bia');
select public.submit_game_score('arrancada', 10800);
select public.submit_game_score('drift', 9000);
select t.login('u_j_caio');
select public.submit_game_score('arrancada', 10500);
select t.login('u_j_bloq');
select public.submit_game_score('arrancada', 10100);
select t.login('u_j_sem');
select public.submit_game_score('arrancada', 20000);

select t.login('u_j_piso');
select t.ok((public.submit_game_score('arrancada', 8000) ->> 'is_best')::boolean, 'piso de 8 s vale');
select t.login('u_j_ana');
-- ranking da equipe: Ana (11000) e Bia (10800) se veem; Caio é de outra equipe; quem a Ana bloqueou some
select t.login('u_j_ana');
select t.ok((select array_agg(username order by rank_pos) = array['bia.jogos', 'ana.jogos'] from public.game_leaderboard('arrancada', 'equipe')), 'ranking da equipe: menor tempo primeiro, sem outra equipe e sem bloqueado');
select t.ok((select is_me from public.game_leaderboard('arrancada', 'equipe') where username = 'ana.jogos'), 'marca quem sou eu');
select t.ok((select array_agg(username order by rank_pos) = array['piso.jogos', 'caio.jogos', 'bia.jogos', 'ana.jogos', 'sem.equipe.jogos'] from public.game_leaderboard('arrancada', 'geral')), 'geral mostra todos menos o bloqueado');
select t.ok((select array_agg(username order by rank_pos) = array['bia.jogos', 'ana.jogos'] from public.game_leaderboard('drift', 'equipe')), 'drift: maior pontuação primeiro');
-- o bloqueado também não me vê
select t.login('u_j_bloq');
select t.ok((select count(*) = 0 from public.game_leaderboard('arrancada', 'equipe') where username = 'ana.jogos'), 'bloqueio vale nos dois sentidos');
-- sem equipe: só eu no ranking da equipe
select t.login('u_j_sem');
select t.ok((select count(*) = 1 from public.game_leaderboard('arrancada', 'equipe')), 'sem equipe vê só a si mesmo');
-- desenhos de pista: ranking separado e limites próprios
select t.login('u_j_ana');
select t.ok((public.submit_game_score('drift:oito', 4000) ->> 'is_best')::boolean, 'drift:oito tem ranking próprio');
select t.ok((select best = 5000 from public.game_best where owner_id = 'u_j_ana' and game = 'drift'), 'o ranking padrão do drift não muda');
select t.ok((public.submit_game_score('arrancada:oitava', 6500) ->> 'is_best')::boolean, 'arrancada 1/8 aceita tempo curto');
select t.throws($$ select public.submit_game_score('arrancada', 6500) $$, 'pontuacao_invalida');
select t.throws($$ select public.submit_game_score('arrancada:meia', 9000) $$, 'pontuacao_invalida');
select t.ok((public.submit_game_score('arrancada:meia', 15000) ->> 'is_best')::boolean, 'meia milha aceita 15 s');
select t.throws($$ select public.submit_game_score('drift:inventado', 100) $$, 'jogo_invalido');
select t.throws($$ select * from public.game_leaderboard('arrancada:xyz', 'geral') $$, 'jogo_invalido');
select t.ok((select count(*) = 1 from public.game_leaderboard('drift:oito', 'geral')), 'ranking do desenho só tem quem jogou nele');
select t.ok((select count(*) = 1 from public.game_crew_leaderboard('arrancada:meia')), 'equipes por desenho');
-- ranking das equipes: melhor marca de cada equipe (sem o bloqueado), menor tempo primeiro
select t.login('u_j_ana');
select t.ok((select array_agg(name order by rank_pos) = array['Outra equipe jogos', 'Equipe jogos'] from public.game_crew_leaderboard('arrancada')), 'equipes: ordem pelo melhor tempo');
select t.ok((select best = 10800 from public.game_crew_leaderboard('arrancada') where name = 'Equipe jogos'), 'melhor da equipe ignora bloqueado');
select t.ok((select is_mine from public.game_crew_leaderboard('arrancada') where name = 'Equipe jogos'), 'marca a minha equipe');
select t.ok((select count(*) = 1 from public.game_crew_leaderboard('drift')), 'drift: só equipes com pontuação');
select t.throws($$ select * from public.game_crew_leaderboard('x') $$, 'jogo_invalido');
-- exportação inclui os jogos
select t.login('u_j_ana');
select t.ok(jsonb_array_length(public.my_data_export() -> 'minijogos') = 5, 'exportação traz os melhores dos jogos');
reset role;
-- limite de volume
select t.user('u_j_spam', 'spam.jogos');
set local role authenticated;
select t.login('u_j_spam');
do $$ begin for i in 1..120 loop perform public.submit_game_score('arrancada', 20000 + i); end loop; end $$;
select t.throws($$ select public.submit_game_score('arrancada', 20000) $$, 'limite_de_envios');
rollback;

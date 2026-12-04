-- Conta nova já aparece no mapa pra própria equipe ("Minhas equipes"), em vez de Fantasma.
-- Só vale pra contas criadas daqui pra frente; quem já existe mantém a escolha que tem.
-- Continua valendo tudo do visible_cars(): posição aproximada pra quem não é da equipe, zonas privadas, bloqueio.
alter table public.profiles alter column visibility set default 'crew';

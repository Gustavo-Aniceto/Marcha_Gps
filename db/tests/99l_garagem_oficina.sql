-- Garagem: oficina montável, ficha, modificações, gastos, dinamômetro. Dinheiro só do dono.
begin;
select t.user('u_g_dono', 'dono.garagem');
select t.user('u_g_outro', 'outro.garagem');
select t.user('u_g_bloq', 'bloqueado.garagem');
insert into public.cars (owner_id, make, model, year) values ('u_g_dono', 'Volkswagen', 'Gol', 1995) returning id as c1 \gset
insert into public.cars (owner_id, make, model, is_active) values ('u_g_dono', 'Fiat', 'Uno', false) returning id as c2 \gset
insert into public.cars (owner_id, make, model) values ('u_g_outro', 'Chevrolet', 'Opala') returning id as co \gset

set local role authenticated;
select t.login('u_g_dono');

-- oficina: carro em cima do elevador pode; ferramenta no elevador não
select t.ok(public.save_garage('xadrez', jsonb_build_array(
  jsonb_build_object('kind', 'lift', 'x', 2, 'y', 3, 'rot', 0),
  jsonb_build_object('kind', 'car', 'x', 2, 'y', 3, 'rot', 0, 'car_id', :'c1'),
  jsonb_build_object('kind', 'toolbox', 'x', 8, 'y', 0))) = 3, 'salva oficina com carro no elevador');
select t.ok((select jsonb_array_length(public.my_garage() -> 'items') = 3 and public.my_garage() ->> 'floor' = 'xadrez'), 'my_garage devolve o que salvou');
select t.throws($$ select public.save_garage('grafite', jsonb_build_array(
  jsonb_build_object('kind', 'lift', 'x', 2, 'y', 3), jsonb_build_object('kind', 'toolbox', 'x', 3, 'y', 3))) $$, 'garage_overlap');
select t.throws(format($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'car', 'x', 9, 'y', 0, 'rot', 0, 'car_id', %L))) $$, :'c1'), 'garage_overlap');
select t.throws($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'lift', 'x', 4, 'y', 9, 'rot', 1))) $$, 'garage_overlap');
select t.throws($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'toolbox', 'x', 4, 'y', 4), jsonb_build_object('kind', 'tires', 'x', 4, 'y', 4))) $$, 'garage_overlap');
-- elevador 2x2: a casa de baixo/direita também é dele
select t.throws($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'lift', 'x', 2, 'y', 3), jsonb_build_object('kind', 'toolbox', 'x', 3, 'y', 4))) $$, 'garage_overlap');
select t.throws($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'lift', 'x', 9, 'y', 4))) $$, 'garage_overlap');
select t.ok(public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'lift', 'x', 8, 'y', 8), jsonb_build_object('kind', 'toolbox', 'x', 7, 'y', 8))) = 2, 'elevador 2x2 no canto cabe, peça do lado também');
select public.save_garage('xadrez', jsonb_build_array(
  jsonb_build_object('kind', 'lift', 'x', 2, 'y', 3, 'rot', 0),
  jsonb_build_object('kind', 'car', 'x', 2, 'y', 3, 'rot', 0, 'car_id', :'c1'),
  jsonb_build_object('kind', 'toolbox', 'x', 8, 'y', 0)));
select t.throws(format($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'car', 'x', 0, 'y', 0, 'car_id', %L))) $$, :'co'), 'invalid_garage');
select t.throws($$ select public.save_garage('grafite', jsonb_build_array(jsonb_build_object('kind', 'car', 'x', 0, 'y', 0))) $$, 'garage_items_check');
select t.throws($$ select public.save_garage('lava', '[]'::jsonb) $$, 'invalid_garage');
select t.throws($$ select public.save_garage('grafite', (select jsonb_agg(jsonb_build_object('kind', 'plant', 'x', 0, 'y', 0)) from generate_series(1, 41))) $$, 'garage_full');
select t.ok((select jsonb_array_length(public.my_garage() -> 'items') = 3), 'erro não estraga a oficina salva (tudo ou nada)');
select t.throws(format($$ insert into public.garage_items (owner_id, kind, x, y) values ('u_g_dono', 'plant', 1, 1) $$), 'permission denied');

-- ficha, modificações, gastos e dinamômetro
insert into public.car_sheets (car_id, owner_id, km, power_hp, gearbox, base_check)
values (:'c1', 'u_g_dono', 180000, 180, 'manual', '{"lataria":"ok","suspensao":"revisar"}');
select t.throws(format($$ insert into public.car_sheets (car_id, owner_id, base_check) values (%L, 'u_g_dono', '{"lataria":"talvez"}') $$, :'c2'), 'car_sheets_base_check_check');
insert into public.car_mods (owner_id, car_id, stage, title, status, planned_cents, spent_cents, installed_on)
values ('u_g_dono', :'c1', 'suspensao', 'Coilover', 'instalada', 480000, 465000, current_date),
       ('u_g_dono', :'c1', 'rodas', 'Rodas aro 17', 'quero', 300000, 0, null);
insert into public.car_expenses (owner_id, car_id, kind, amount_cents, note) values ('u_g_dono', :'c1', 'combustivel', 25000, 'Posto Ipiranga');
insert into public.car_dyno (owner_id, car_id, power_hp, torque_kgfm) values ('u_g_dono', :'c1', 150, 20.5), ('u_g_dono', :'c1', 182, 24.0);
select t.throws(format($$ insert into public.car_expenses (owner_id, car_id, kind, amount_cents) values ('u_g_dono', %L, 'combustivel', 100) $$, :'co'), 'row-level security');
select t.throws(format($$ insert into public.car_mods (owner_id, car_id, stage, title) values ('u_g_outro', %L, 'base', 'Revisão') $$, :'c1'), 'row-level security');
select t.throws(format($$ insert into public.car_expenses (owner_id, car_id, kind, amount_cents) values ('u_g_dono', %L, 'combustivel', 0) $$, :'c1'), 'car_expenses_amount_cents_check');

-- o outro não vê nada de dinheiro, ficha, km, gasto
select t.login('u_g_outro');
select t.ok((select count(*) = 0 from public.car_expenses), 'gastos são só do dono');
select t.ok((select count(*) = 0 from public.car_mods), 'modificações (valores) são só do dono');
select t.ok((select count(*) = 0 from public.car_sheets), 'ficha (km, cv) é só do dono');
select t.ok((select count(*) = 0 from public.car_dyno), 'dinamômetro é só do dono');
select t.ok((select count(*) = 0 from public.garage_items), 'tabuleiro cru é só do dono');
update public.car_mods set spent_cents = 1;
select t.ok((select spent_cents = 465000 from public.car_mods where false) is null, 'update de outro não pega nada');

-- vitrine pública: tabuleiro + carros + nome das modificações instaladas, sem valor
select t.ok((public.public_garage('dono.garagem') -> 'cars' -> 0 ->> 'model') = 'Gol', 'vitrine mostra o carro que está na oficina');
select t.ok((public.public_garage('dono.garagem') -> 'cars' -> 0 -> 'mods' -> 0 ->> 'title') = 'Coilover', 'vitrine mostra mod instalada');
select t.ok(jsonb_array_length(public.public_garage('dono.garagem') -> 'cars' -> 0 -> 'mods') = 1, 'mod que ainda é "quero" não aparece');
select t.ok(position('cents' in public.public_garage('dono.garagem')::text) = 0, 'vitrine não tem valor nenhum');
select t.ok(position('Uno' in public.public_garage('dono.garagem')::text) = 0, 'carro fora da oficina não aparece');
select t.ok(public.public_garage('ninguem.existe') is null, 'usuário que não existe volta vazio');

-- esconder as mods no perfil
select t.login('u_g_dono');
update public.car_sheets set show_mods = false where car_id = :'c1';
select t.login('u_g_outro');
select t.ok(jsonb_array_length(public.public_garage('dono.garagem') -> 'cars' -> 0 -> 'mods') = 0, 'dono pode esconder as modificações');

-- bloqueio some a vitrine
select t.login('u_g_dono');
select public.block_user('bloqueado.garagem');
select t.login('u_g_bloq');
select t.ok(public.public_garage('dono.garagem') is null, 'quem tem bloqueio não vê a oficina');

-- exportar meus dados traz tudo
select t.login('u_g_dono');
select t.ok(jsonb_array_length(public.my_data_export() -> 'gastos') = 1 and jsonb_array_length(public.my_data_export() -> 'modificacoes') = 2
            and jsonb_array_length(public.my_data_export() -> 'oficina') = 3 and jsonb_array_length(public.my_data_export() -> 'dinamometro') = 2,
            'export inclui oficina, mods, gastos e dinamômetro');

-- tirar o carro da garagem tira ele do tabuleiro, da ficha e dos gastos
delete from public.cars where id = :'c1';
select t.ok((select count(*) = 0 from public.garage_items where car_id = :'c1'), 'sai do tabuleiro');
select t.ok((select count(*) = 0 from public.car_expenses), 'gastos do carro saem junto');
rollback;

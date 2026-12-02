-- Marcha GPS — garagem de verdade: oficina montável (tabuleiro 10x10 com o carro dentro), ficha do carro,
-- modificações (feitas e futuras, previsto x realizado), gastos e dinamômetro.
-- Dinheiro, km e anotações são SÓ do dono (RLS própria). O que os outros veem passa por public_garage():
-- o tabuleiro, os carros que estão nele e o NOME das modificações já instaladas (nunca valores).

-- ---------------------------------------------------------------------------
-- 1) Ficha privada do carro (fica fora de `cars`, que qualquer perfil consegue ler)
-- ---------------------------------------------------------------------------
create table public.car_sheets (
  car_id      uuid primary key references public.cars (id) on delete cascade,
  owner_id    text not null references public.profiles (id) on delete cascade,
  km          integer check (km is null or km between 0 and 2000000),
  power_hp    integer check (power_hp is null or power_hp between 10 and 3000),
  gearbox     text check (gearbox in ('manual', 'automatico')),
  notes       text check (notes is null or length(notes) <= 500),
  -- estado da base: lataria, eletrica, suspensao, motor, interior = ok | revisar | nao_sei
  base_check  jsonb not null default '{}'
              check (jsonb_typeof(base_check) = 'object' and length(base_check::text) <= 300
                     and not jsonb_path_exists(base_check, '$.* ? (@ != "ok" && @ != "revisar" && @ != "nao_sei")')),
  show_mods   boolean not null default true,   -- mostrar o nome das modificações instaladas no perfil
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2) Modificações: o que quer fazer, o que já comprou e o que já está no carro
-- ---------------------------------------------------------------------------
create table public.car_mods (
  id             uuid primary key default gen_random_uuid(),
  owner_id       text not null references public.profiles (id) on delete cascade,
  car_id         uuid not null references public.cars (id) on delete cascade,
  stage          text not null check (stage in ('base', 'rodas', 'suspensao', 'estetica', 'motor', 'interior', 'outro')),
  title          text not null check (length(btrim(title)) between 2 and 80),
  status         text not null default 'quero' check (status in ('quero', 'guardada', 'instalada')),
  planned_cents  integer not null default 0 check (planned_cents between 0 and 100000000),
  spent_cents    integer not null default 0 check (spent_cents between 0 and 100000000),
  shop           text check (shop is null or length(shop) <= 60),
  note           text check (note is null or length(note) <= 300),
  installed_on   date,
  created_at     timestamptz not null default now()
);
create index on public.car_mods (car_id, stage);
create index on public.car_mods (owner_id);

-- ---------------------------------------------------------------------------
-- 3) Gastos (combustível, manutenção, seguro...)
-- ---------------------------------------------------------------------------
create table public.car_expenses (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null references public.profiles (id) on delete cascade,
  car_id        uuid not null references public.cars (id) on delete cascade,
  kind          text not null check (kind in ('combustivel', 'manutencao', 'seguro', 'imposto', 'pedagio',
                                              'estacionamento', 'lavagem', 'multa', 'outro')),
  amount_cents  integer not null check (amount_cents > 0 and amount_cents <= 100000000),
  spent_on      date not null default current_date,
  km            integer check (km is null or km between 0 and 2000000),
  note          text check (note is null or length(note) <= 120),
  created_at    timestamptz not null default now()
);
create index on public.car_expenses (car_id, spent_on desc);
create index on public.car_expenses (owner_id, spent_on desc);

-- ---------------------------------------------------------------------------
-- 4) Dinamômetro: a primeira medição é o "antes"; as outras mostram quanto o projeto ganhou
-- ---------------------------------------------------------------------------
create table public.car_dyno (
  id            uuid primary key default gen_random_uuid(),
  owner_id      text not null references public.profiles (id) on delete cascade,
  car_id        uuid not null references public.cars (id) on delete cascade,
  measured_on   date not null default current_date,
  power_hp      integer not null check (power_hp between 10 and 3000),
  torque_kgfm   numeric(5,1) check (torque_kgfm is null or torque_kgfm between 1 and 999),
  note          text check (note is null or length(note) <= 120),
  created_at    timestamptz not null default now()
);
create index on public.car_dyno (car_id, measured_on);

-- ---------------------------------------------------------------------------
-- 5) A oficina: tabuleiro 10x10. Escrita só por save_garage() (valida tudo de uma vez).
-- ---------------------------------------------------------------------------
create table public.garage_settings (
  owner_id  text primary key references public.profiles (id) on delete cascade,
  floor     text not null default 'grafite' check (floor in ('grafite', 'concreto', 'xadrez', 'verde'))
);

create table public.garage_items (
  id        uuid primary key default gen_random_uuid(),
  owner_id  text not null references public.profiles (id) on delete cascade,
  kind      text not null check (kind in ('car', 'lift', 'toolbox', 'tires', 'parts', 'shelf', 'neon', 'plant', 'fridge', 'flag')),
  x         smallint not null check (x between 0 and 9),
  y         smallint not null check (y between 0 and 9),
  rot       smallint not null default 0 check (rot in (0, 1)),   -- 0 = ao longo do x, 1 = ao longo do y
  car_id    uuid references public.cars (id) on delete cascade,
  check ((kind = 'car') = (car_id is not null))
);
create index on public.garage_items (owner_id);
create unique index garage_items_one_per_car on public.garage_items (car_id) where car_id is not null;

-- ---------------------------------------------------------------------------
-- RLS: tudo só do dono
-- ---------------------------------------------------------------------------
alter table public.car_sheets       enable row level security;
alter table public.car_mods         enable row level security;
alter table public.car_expenses     enable row level security;
alter table public.car_dyno         enable row level security;
alter table public.garage_settings  enable row level security;
alter table public.garage_items     enable row level security;

grant select, insert, update, delete on public.car_sheets, public.car_mods, public.car_expenses, public.car_dyno to authenticated;
grant select on public.garage_settings, public.garage_items to authenticated;

-- a pessoa só mexe em carro que é dela
create policy car_sheets_own on public.car_sheets for all to authenticated
  using (owner_id = auth.user_id())
  with check (owner_id = auth.user_id() and exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.user_id()));
create policy car_mods_own on public.car_mods for all to authenticated
  using (owner_id = auth.user_id())
  with check (owner_id = auth.user_id() and exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.user_id()));
create policy car_expenses_own on public.car_expenses for all to authenticated
  using (owner_id = auth.user_id())
  with check (owner_id = auth.user_id() and exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.user_id()));
create policy car_dyno_own on public.car_dyno for all to authenticated
  using (owner_id = auth.user_id())
  with check (owner_id = auth.user_id() and exists (select 1 from public.cars c where c.id = car_id and c.owner_id = auth.user_id()));
create policy garage_settings_own on public.garage_settings for select to authenticated using (owner_id = auth.user_id());
create policy garage_items_own on public.garage_items for select to authenticated using (owner_id = auth.user_id());

-- ---------------------------------------------------------------------------
-- Funções
-- ---------------------------------------------------------------------------
-- Minha oficina (piso + peças no tabuleiro)
create or replace function public.my_garage()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid text := public.require_profile();
begin
  return jsonb_build_object(
    'floor', coalesce((select floor from public.garage_settings where owner_id = v_uid), 'grafite'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'x', i.x, 'y', i.y, 'rot', i.rot, 'car_id', i.car_id)
                                        order by i.y, i.x) from public.garage_items i where i.owner_id = v_uid), '[]'));
end $$;

-- Salva a oficina inteira de uma vez: no máximo 40 peças; carro e elevador ocupam 2 casas; só o carro pode ficar em cima do elevador
create or replace function public.save_garage(p_floor text, p_items jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare v_uid text := public.require_profile(); v_n integer;
begin
  if p_floor is null or p_floor not in ('grafite', 'concreto', 'xadrez', 'verde') then raise exception 'invalid_garage'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'invalid_garage'; end if;
  v_n := jsonb_array_length(p_items);
  if v_n > 40 then raise exception 'garage_full'; end if;

  delete from public.garage_items where owner_id = v_uid;
  insert into public.garage_items (owner_id, kind, x, y, rot, car_id)
  select v_uid, e ->> 'kind', (e ->> 'x')::smallint, (e ->> 'y')::smallint,
         coalesce((e ->> 'rot')::smallint, 0), nullif(e ->> 'car_id', '')::uuid
    from jsonb_array_elements(p_items) e;

  -- carro tem que ser da própria pessoa
  if exists (select 1 from public.garage_items i
              where i.owner_id = v_uid and i.car_id is not null
                and not exists (select 1 from public.cars c where c.id = i.car_id and c.owner_id = v_uid)) then
    raise exception 'invalid_garage';
  end if;
  -- cabe no tabuleiro e nada se sobrepõe
  if exists (
    with cells as (
      select i.id, i.kind, i.x + case when i.rot = 0 then g else 0 end as cx, i.y + case when i.rot = 1 then g else 0 end as cy
        from public.garage_items i
        cross join lateral generate_series(0, case when i.kind in ('car', 'lift') then 1 else 0 end) g
       where i.owner_id = v_uid)
    select 1 from cells a
     where a.cx > 9 or a.cy > 9
        or exists (select 1 from cells b
                    where b.id <> a.id and b.cx = a.cx and b.cy = a.cy
                      and not (a.kind = 'car' and b.kind = 'lift') and not (a.kind = 'lift' and b.kind = 'car'))
  ) then
    raise exception 'garage_overlap';
  end if;

  insert into public.garage_settings (owner_id, floor) values (v_uid, p_floor)
  on conflict (owner_id) do update set floor = excluded.floor;
  return v_n;
end $$;

-- A oficina de outra pessoa: tabuleiro, carros que estão nele e o nome das modificações instaladas (sem valores)
create or replace function public.public_garage(p_username text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_owner text;
begin
  if not public.has_profile() then return null; end if;
  select id into v_owner from public.profiles where username = lower(btrim(p_username));
  if v_owner is null or public.blocked_with(v_owner) then return null; end if;
  return jsonb_build_object(
    'floor', coalesce((select floor from public.garage_settings where owner_id = v_owner), 'grafite'),
    'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'x', i.x, 'y', i.y, 'rot', i.rot, 'car_id', i.car_id)
                                        order by i.y, i.x) from public.garage_items i where i.owner_id = v_owner), '[]'),
    'cars', coalesce((select jsonb_agg(jsonb_build_object(
                'id', c.id, 'make', c.make, 'model', c.model, 'year', c.year, 'color', c.color, 'body_type', c.body_type,
                'tint', c.tint, 'spoiler', c.spoiler, 'neon', c.neon,
                'mods', case when coalesce(s.show_mods, true)
                              then coalesce((select jsonb_agg(jsonb_build_object('stage', m.stage, 'title', m.title)
                                                               order by m.installed_on nulls last, m.created_at)
                                               from public.car_mods m where m.car_id = c.id and m.status = 'instalada'), '[]')
                              else '[]'::jsonb end))
                from public.cars c left join public.car_sheets s on s.car_id = c.id
               where c.owner_id = v_owner
                 and exists (select 1 from public.garage_items i where i.car_id = c.id)), '[]'));
end $$;

revoke execute on function public.my_garage(), public.save_garage(text, jsonb), public.public_garage(text) from public, anonymous;
grant execute on function public.my_garage(), public.save_garage(text, jsonb), public.public_garage(text) to authenticated;

-- Baixar meus dados passa a incluir a ficha, as modificações, os gastos, o dinamômetro e a oficina
create or replace function public.my_data_export()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid text := public.require_profile();
begin
  return jsonb_build_object(
    'gerado_em', now(),
    'perfil', (select to_jsonb(p) - 'is_master' from public.profiles p where p.id = v_uid),
    'carros', coalesce((select jsonb_agg(to_jsonb(c)) from public.cars c where c.owner_id = v_uid), '[]'),
    'ficha_dos_carros', coalesce((select jsonb_agg(to_jsonb(s) - 'owner_id') from public.car_sheets s where s.owner_id = v_uid), '[]'),
    'modificacoes', coalesce((select jsonb_agg(to_jsonb(m) - 'owner_id') from public.car_mods m where m.owner_id = v_uid), '[]'),
    'gastos', coalesce((select jsonb_agg(jsonb_build_object('carro', x.car_id, 'tipo', x.kind, 'valor_reais', x.amount_cents / 100.0,
                                                            'dia', x.spent_on, 'km', x.km, 'nota', x.note))
                          from public.car_expenses x where x.owner_id = v_uid), '[]'),
    'dinamometro', coalesce((select jsonb_agg(to_jsonb(d) - 'owner_id') from public.car_dyno d where d.owner_id = v_uid), '[]'),
    'oficina', coalesce((select jsonb_agg(jsonb_build_object('tipo', i.kind, 'x', i.x, 'y', i.y, 'giro', i.rot))
                           from public.garage_items i where i.owner_id = v_uid), '[]'),
    'equipes', coalesce((select jsonb_agg(jsonb_build_object('equipe', cr.name, 'papel', m.role, 'status', m.status,
                                                             'desde', m.joined_at))
                           from public.crew_members m join public.crews cr on cr.id = m.crew_id where m.user_id = v_uid), '[]'),
    'posts', coalesce((select jsonb_agg(jsonb_build_object('texto', x.body, 'foto', x.photo_key, 'em', x.created_at))
                         from public.posts x where x.author_id = v_uid), '[]'),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('texto', x.body, 'em', x.created_at))
                               from public.post_comments x where x.author_id = v_uid), '[]'),
    'avisos_no_mapa', coalesce((select jsonb_agg(jsonb_build_object('tipo', r.kind, 'lat', r.lat, 'lon', r.lon, 'em', r.created_at))
                                  from public.reports r where r.author_id = v_uid), '[]'),
    'presencas_em_eventos', coalesce((select jsonb_agg(jsonb_build_object('evento', e.title, 'dia', e.starts_at))
                                        from public.event_rsvps v join public.events e on e.id = v.event_id
                                       where v.user_id = v_uid), '[]'),
    'zonas_privadas', coalesce((select jsonb_agg(to_jsonb(z) - 'user_id') from public.private_zones z where z.user_id = v_uid), '[]'),
    'historico_de_posicao', 'guardado só por pouco tempo para a equipe; não é exportado em detalhe'
  );
end $$;

-- Marcha GPS — oficina: elevador e carro passam a ocupar 2x2 casas (antes 2x1), pro carro ficar maior e proporcional.
-- `rot` agora só diz pra onde a frente do carro aponta (e o sentido dos trilhos do elevador): a área é quadrada.

-- Quem já tinha oficina salva: encosta carro/elevador dentro do tabuleiro e tira da planta os que passariam a bater
-- em outra peça (o carro volta pra lista de "seus carros" e o elevador pode ser colocado de novo).
update public.garage_items set x = least(x, 8), y = least(y, 8) where kind in ('car', 'lift');

delete from public.garage_items d
 where d.id in (
   with cells as (
     select i.id, i.owner_id, i.kind, i.x + gx as cx, i.y + gy as cy
       from public.garage_items i
       cross join lateral generate_series(0, case when i.kind in ('car', 'lift') then 1 else 0 end) gx
       cross join lateral generate_series(0, case when i.kind in ('car', 'lift') then 1 else 0 end) gy)
   select a.id from cells a
     join cells b on b.owner_id = a.owner_id and b.id <> a.id and b.cx = a.cx and b.cy = a.cy
    where a.kind in ('car', 'lift')
      and not ((a.kind = 'car' and b.kind = 'lift') or (a.kind = 'lift' and b.kind = 'car'))
      and (b.kind not in ('car', 'lift') or (a.kind = b.kind and a.id > b.id)));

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
      select i.id, i.kind, i.x + gx as cx, i.y + gy as cy
        from public.garage_items i
        cross join lateral generate_series(0, case when i.kind in ('car', 'lift') then 1 else 0 end) gx
        cross join lateral generate_series(0, case when i.kind in ('car', 'lift') then 1 else 0 end) gy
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


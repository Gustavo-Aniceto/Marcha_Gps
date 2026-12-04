-- Casa e Trabalho: dois tipos novos de lugar salvo (só dela, igual aos outros).
-- Só pode haver uma casa e um trabalho por pessoa: salvar outra troca a anterior.
alter table public.saved_places drop constraint saved_places_kind_check;
alter table public.saved_places add constraint saved_places_kind_check
  check (kind in ('favorito', 'role', 'destino', 'casa', 'trabalho'));

create or replace function public.saved_places_single()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('casa', 'trabalho') then
    delete from public.saved_places where owner_id = new.owner_id and kind = new.kind and id <> new.id;
  end if;
  return new;
end $$;
revoke all on function public.saved_places_single() from public, anonymous, authenticated;

create trigger saved_places_single before insert or update of kind on public.saved_places
  for each row execute function public.saved_places_single();

-- Endurecimento (auditoria de 03/12/2026)

-- 1) Conferir convite sem login só pelo Worker (usuário importador). A Data API não precisa mais
--    deixar o papel anônimo chamar a função (cada tentativa é uma chance de adivinhar código).
revoke execute on function public.check_invite(text) from anonymous;

-- 2) Fotos do carro: antes qualquer texto/lista entrava em cars.photo_paths (inclusive foto de outra pessoa
--    ou lista enorme). Agora até 3 fotos e cada chave tem que ser da própria pessoa (ou do id antigo reconectado).
create or replace function public.cars_check_photos() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if tg_op = 'UPDATE' and new.photo_paths is not distinct from old.photo_paths then return new; end if;
  if cardinality(coalesce(new.photo_paths, '{}')) > 3 then raise exception 'photo_paths_demais'; end if;
  foreach k in array coalesce(new.photo_paths, '{}') loop
    if not public.check_own_photo_key(k, new.owner_id) then raise exception 'photo_key_invalida'; end if;
  end loop;
  return new;
end $$;
revoke execute on function public.cars_check_photos() from public, anonymous, authenticated;

drop trigger if exists cars_check_photos on public.cars;
create trigger cars_check_photos before insert or update of photo_paths on public.cars
  for each row execute function public.cars_check_photos();

-- 3) Índices nas chaves estrangeiras que as telas e o apagar conta usam muito.
create index if not exists invites_created_by_idx       on public.invites (created_by);
create index if not exists invites_used_by_idx          on public.invites (used_by) where used_by is not null;
create index if not exists events_created_by_idx        on public.events (created_by);
create index if not exists event_rsvps_user_id_idx      on public.event_rsvps (user_id);
create index if not exists post_comments_author_id_idx  on public.post_comments (author_id);
create index if not exists post_likes_user_id_idx       on public.post_likes (user_id);
create index if not exists poll_votes_user_id_idx       on public.poll_votes (user_id);
create index if not exists reports_author_id_idx        on public.reports (author_id) where author_id is not null;
create index if not exists crew_members_sponsor_id_idx  on public.crew_members (sponsor_id) where sponsor_id is not null;
create index if not exists convoys_created_by_idx       on public.convoys (created_by);
create index if not exists sos_responders_user_id_idx   on public.sos_responders (user_id);
create index if not exists event_media_user_id_idx      on public.event_media (user_id);
create index if not exists profiles_invited_by_idx      on public.profiles (invited_by) where invited_by is not null;

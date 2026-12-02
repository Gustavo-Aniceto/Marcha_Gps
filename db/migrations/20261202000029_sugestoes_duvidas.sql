-- Sugestões e dúvidas: a pessoa escreve pro Adm Master dentro do app e vê a resposta.
-- Só o dono lê as próprias mensagens; escrever é só por send_feedback() (limite diário); o Adm Master lê e responde.

create table public.feedback_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('sugestao', 'duvida', 'problema', 'elogio')),
  body        text not null check (length(body) between 5 and 1000),
  status      text not null default 'novo' check (status in ('novo', 'visto', 'respondido', 'arquivado')),
  reply       text check (reply is null or length(reply) between 1 and 1000),
  replied_at  timestamptz,
  replied_by  text references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.feedback_messages (user_id, created_at desc);
create index on public.feedback_messages (status, created_at desc);
alter table public.feedback_messages enable row level security;
grant select on public.feedback_messages to authenticated;
create policy feedback_own on public.feedback_messages for select to authenticated
  using (user_id = auth.user_id());
-- escrita só pelas funções abaixo

-- manda a mensagem (até 5 por dia) e avisa todo Adm Master
create or replace function public.send_feedback(p_kind text, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := public.require_profile();
  v_body text := btrim(coalesce(p_body, ''));
  v_id   uuid;
  v_name text;
  v_label text;
begin
  if p_kind is null or p_kind not in ('sugestao', 'duvida', 'problema', 'elogio') then raise exception 'invalid_kind'; end if;
  if length(v_body) < 5 or length(v_body) > 1000 then raise exception 'invalid_body'; end if;
  if (select count(*) from public.feedback_messages where user_id = v_uid and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'limite_diario';
  end if;
  insert into public.feedback_messages (user_id, kind, body) values (v_uid, p_kind, v_body) returning id into v_id;
  select username into v_name from public.profiles where id = v_uid;
  v_label := case p_kind when 'sugestao' then 'Sugestão' when 'duvida' then 'Dúvida' when 'problema' then 'Problema' else 'Elogio' end;
  perform public.notify_masters('mensagem', v_label || ' de @' || v_name, v_body, '/mensagens');
  return v_id;
end $$;

-- minhas mensagens e as respostas
create or replace function public.my_feedback()
returns table (id uuid, kind text, body text, status text, reply text, replied_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select f.id, f.kind, f.body, f.status, f.reply, f.replied_at, f.created_at
    from public.feedback_messages f
   where f.user_id = public.require_profile()
   order by f.created_at desc
   limit 50;
$$;

-- caixa do Adm Master: 'open' (novas e vistas), 'done' (respondidas) ou 'archived'
create or replace function public.master_feedback(p_status text default 'open')
returns table (id uuid, username text, display_name text, kind text, body text, status text, reply text,
               replied_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_master(public.require_profile()) then raise exception 'forbidden'; end if;
  return query
  select f.id, p.username, p.display_name, f.kind, f.body, f.status, f.reply, f.replied_at, f.created_at
    from public.feedback_messages f join public.profiles p on p.id = f.user_id
   where case p_status when 'done' then f.status = 'respondido'
                       when 'archived' then f.status = 'arquivado'
                       else f.status in ('novo', 'visto') end
   order by f.created_at desc
   limit 200;
end $$;

-- quantas esperam resposta (bolinha na Conta); 0 pra quem não é master
create or replace function public.master_feedback_count()
returns integer language sql stable security definer set search_path = public as $$
  select case when public.has_profile() and public.is_master(public.current_uid())
              then (select count(*)::int from public.feedback_messages where status in ('novo', 'visto')) else 0 end;
$$;

-- responde (a pessoa recebe a notificação e vê a resposta em "Sugestões e dúvidas")
create or replace function public.reply_feedback(p_id uuid, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me    text := public.require_profile();
  v_reply text := btrim(coalesce(p_reply, ''));
  v_to    text;
begin
  if not public.is_master(v_me) then raise exception 'forbidden'; end if;
  if length(v_reply) < 1 or length(v_reply) > 1000 then raise exception 'invalid_body'; end if;
  update public.feedback_messages
     set reply = v_reply, status = 'respondido', replied_at = now(), replied_by = v_me
   where id = p_id returning user_id into v_to;
  if v_to is null then raise exception 'not_found'; end if;
  -- resposta chega sempre (não depende da preferência de notificação)
  insert into public.notifications (user_id, kind, topic, title, body, link)
  values (v_to, 'resposta', 'social', 'O Marcha GPS respondeu sua mensagem', left(v_reply, 300), '/fale-conosco');
end $$;

-- marcar como vista, voltar pra novas ou arquivar (sem responder)
create or replace function public.set_feedback_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_master(public.require_profile()) then raise exception 'forbidden'; end if;
  if p_status not in ('novo', 'visto', 'arquivado') then raise exception 'invalid_status'; end if;
  update public.feedback_messages set status = p_status where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

revoke execute on function public.send_feedback(text, text), public.my_feedback(), public.master_feedback(text),
  public.master_feedback_count(), public.reply_feedback(uuid, text), public.set_feedback_status(uuid, text) from public, anonymous;
grant execute on function public.send_feedback(text, text), public.my_feedback(), public.master_feedback(text),
  public.master_feedback_count(), public.reply_feedback(uuid, text), public.set_feedback_status(uuid, text) to authenticated;

-- baixar meus dados passa a incluir as mensagens enviadas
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
    'mensagens_enviadas', coalesce((select jsonb_agg(jsonb_build_object('tipo', f.kind, 'texto', f.body, 'resposta', f.reply, 'em', f.created_at))
                                      from public.feedback_messages f where f.user_id = v_uid), '[]'),
    'historico_de_posicao', 'guardado só por pouco tempo para a equipe; não é exportado em detalhe'
  );
end $$;

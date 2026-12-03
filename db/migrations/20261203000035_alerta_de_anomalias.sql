-- "Me avise quando algo estranho acontecer": o agendamento de hora em hora chama check_anomalies().
-- Se algum número da última hora passa do limite, o master recebe uma notificação (push junto).
-- Cada tipo de alerta só repete depois de 6 horas.
create table if not exists public.anomaly_alerts (
  kind text primary key,
  last_at timestamptz not null default now()
);
alter table public.anomaly_alerts enable row level security; -- sem policy: ninguém lê pela Data API

create or replace function public.check_anomalies()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sent integer := 0;
  r record;
begin
  for r in
    select * from (values
      ('contas',    'Muitas contas novas na última hora',        (select count(*) from public.profiles where created_at > now() - interval '1 hour'),                30),
      ('denuncias', 'Muitas denúncias na última hora',           (select count(*) from public.content_reports where created_at > now() - interval '1 hour'),         10),
      ('convites',  'Muitos convites usados na última hora',     (select count(*) from public.invites where used_at > now() - interval '1 hour'),                    30),
      ('erros',     'Pico de erros no app na última hora',       (select coalesce(sum(hits), 0) from public.app_errors where last_at > now() - interval '1 hour'),   200),
      ('feedback',  'Muitas mensagens de sugestão/dúvida',       (select count(*) from public.feedback_messages where created_at > now() - interval '1 hour'),       20)
    ) as t(kind, title, n, lim)
  loop
    if r.n >= r.lim
       and not exists (select 1 from public.anomaly_alerts a where a.kind = r.kind and a.last_at > now() - interval '6 hours') then
      perform public.notify_masters('saude', r.title, r.n || ' na última hora (limite ' || r.lim || '). Veja em Conta > Moderação.', '/moderacao');
      insert into public.anomaly_alerts (kind, last_at) values (r.kind, now())
        on conflict (kind) do update set last_at = excluded.last_at;
      v_sent := v_sent + 1;
    end if;
  end loop;
  return v_sent;
end;
$$;

revoke execute on function public.check_anomalies() from public, anonymous, authenticated;
grant execute on function public.check_anomalies() to importador;

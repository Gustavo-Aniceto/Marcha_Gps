-- Modo evento: convite ligado ao evento confirma presença; só staff da equipe (ou de equipe convidada) e master
begin;
select t.crew('Kanjo Teste') as k \gset
select t.crew('Vulto Teste') as v \gset
select t.crew('Outra Teste') as o \gset
select t.user('u_ev_fund_k', 'fund.kanjo', :'k', 'verified', 'founder');
select t.user('u_ev_fund_v', 'fund.vulto', :'v', 'verified', 'founder');
select t.user('u_ev_membro', 'membro.k', :'k');
select t.user('u_ev_fora', 'fund.outra', :'o', 'verified', 'founder');
update public.profiles set invites_left = 30 where id in ('u_ev_fund_k', 'u_ev_fund_v', 'u_ev_fora', 'u_ev_membro');
insert into public.events (crew_id, kind, title, starts_at, ends_at, lat, lon, radius_m, created_by)
values (:'k', 'encontro', 'Noite Kanjo x Vulto', now() + interval '2 days', now() + interval '2 days 5 hours',
        -23.46, -46.53, 200, 'u_ev_fund_k') returning id as ev \gset
insert into public.event_guest_crews (event_id, crew_id) values (:'ev', :'v');

set local role authenticated;
select t.login('u_ev_fund_v');
select t.ok((select count(*) = 1 from public.my_event_invite_events() where id = :'ev'), 'fundador da equipe convidada vê o evento');
select public.create_event_invite(:'ev') as code \gset
select t.ok((select used = false from public.my_invite_status(:'code')), 'status: ainda não usado');
select t.login('u_ev_membro');
select t.ok((select count(*) = 0 from public.my_event_invite_events()), 'membro comum não distribui convite de evento');
select t.throws(format($$ select public.create_event_invite(%L) $$, :'ev'), 'forbidden');
select t.login('u_ev_fora');
select t.throws(format($$ select public.create_event_invite(%L) $$, :'ev'), 'forbidden');
select t.ok((select count(*) = 0 from public.my_invite_status(:'code')), 'não vê status do convite dos outros');
select public.create_event_invite() as solto \gset

-- pessoa nova entra com o convite do evento
select t.login('u_ev_novo');
select public.redeem_invite(:'code', 'novo.evento');
reset role;
select t.ok((select count(*) = 1 from public.event_rsvps where event_id = :'ev' and user_id = 'u_ev_novo'), 'entrou com presença confirmada');
select t.ok((select invites_left = 30 from public.profiles where id = 'u_ev_fund_v'), 'fundador não gasta convite (ilimitado)');
set local role authenticated;
select t.login('u_ev_fund_v');
select t.ok((select used and username = 'novo.evento' from public.my_invite_status(:'code')), 'quem gerou vê quem entrou');
rollback;

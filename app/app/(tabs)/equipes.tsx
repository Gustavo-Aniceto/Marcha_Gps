// Equipes, organizada em abas: Minha equipe | Descobrir | Eventos (| Adm, só pro Adm Master).
// Minha equipe: cartão da equipe, atalhos (página, evento, comboio, check-in, convidar, ranks) e seções que abrem e
// fecham: pedidos pra entrar, comboios, membros, convites e tema. O que pede ação agora começa aberto.
import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Body, Button, Card, ErrorText, Field, Label, Mono, Pills, Screen, Title } from '../../src/components/ui';
import { db } from '../../src/lib/db';
import { useSession } from '../../src/lib/session';
import { friendlyError } from '../../src/lib/errors.ts';
import { readableAccent } from '../../src/lib/contrast.ts';
import { copyText, inviteLink } from '../../src/lib/share';
import { colors, corner, type ButtonShape } from '../../src/theme/tokens.ts';
import { InviteCard } from '../../src/components/InviteCard';
import { Avatar } from '../../src/components/Avatar';
import { CrewDirectory, type DirCrew } from '../../src/components/CrewDirectory';
import { EventsBoard } from '../../src/components/EventsBoard';
import { IconBadge } from '../../src/components/Icon';
import { Section, Tile } from '../../src/components/Section';
import { verificationProgress, type Vouch } from '../../src/lib/verification.ts';

interface Crew { id: string; name: string; color: string; button_shape: ButtonShape; city_id: string; avatar_key: string | null }
interface MyMembership { role: 'founder' | 'admin' | 'staff' | 'member'; status: 'pending' | 'verified'; crews: Crew }
interface Member { user_id: string; role: string; status: string; xp: number; profiles: { username: string; avatar_key: string | null } }
interface OpenInvite { code: string; expires_at: string }
interface JoinRequest {
  id: string; crew_id: string; crew_name: string; username: string; avatar_key: string | null;
  message: string | null; created_at: string; car: string | null; crews_in: number;
}
interface Request { id: string; requester_id: string; name: string; city_id: string; city?: { name: string } | null; instagram: string | null; member_count: number; status: string }
interface FounderCode {
  code: string; created_at: string; used_at: string | null; used_by: string | null;
  crew_id: string | null; crew_name: string | null; crew_status: string | null;
  request_status: string | null; request_name: string | null;
}
type Tab = 'minha' | 'descobrir' | 'eventos' | 'adm';

const ROLE: Record<string, string> = { founder: 'FUNDADOR', admin: 'ADMIN', staff: 'STAFF', member: 'MEMBRO' };
const SHAPES: { v: ButtonShape; l: string }[] = [{ v: 'redondo', l: 'Redondo' }, { v: 'reto', l: 'Reto' }, { v: 'quadrado', l: 'Quadrado' }];
const THEME_COLORS = ['#C6FF3D', '#3FA0FF', '#FF4D6D', '#FF8A1F', '#FFD233', '#B36BFF', '#29E0C8', '#FF5FC8', '#EDEFF2'];

export default function Equipes() {
  const router = useRouter();
  const { profile, refreshProfile } = useSession();
  const [mine, setMine] = useState<MyMembership[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [vouches, setVouches] = useState<Vouch[]>([]);
  const [checkins, setCheckins] = useState<string[]>([]);
  const [vouchMsg, setVouchMsg] = useState<{ id: string; text: string; bad?: boolean } | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', city: '', instagram: '', count: '' });
  const [formSent, setFormSent] = useState(false);
  const [master, setMaster] = useState<string | null>(null);
  const [openInvites, setOpenInvites] = useState<OpenInvite[]>([]);
  const [founderInvite, setFounderInvite] = useState<string | null>(null);
  const [founderCodes, setFounderCodes] = useState<FounderCode[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [directory, setDirectory] = useState<DirCrew[]>([]);
  const [canRegister, setCanRegister] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const [convoys, setConvoys] = useState<{ id: string; crew_id: string; title: string; dest_name: string | null; members: number;
                                           joined: boolean; created_by: string }[]>([]);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await db.from('crew_members')
      .select('role, status, crews(id, name, color, button_shape, city_id, avatar_key)').eq('user_id', profile.id);
    const list = (data ?? []) as unknown as MyMembership[];
    setMine(list);
    const crewId = selected ?? list[0]?.crews.id ?? null;
    setSelected(crewId);
    if (crewId) {
      const { data: m } = await db.from('crew_members')
        .select('user_id, role, status, xp, profiles!crew_members_user_id_fkey(username, avatar_key)').eq('crew_id', crewId)
        .order('status').order('xp', { ascending: false });
      setMembers((m ?? []) as unknown as Member[]);
      const [vv, ck] = await Promise.all([
        db.from('member_vouches').select('member_id, voucher_id').eq('crew_id', crewId),
        db.from('member_checkins').select('member_id').eq('crew_id', crewId),
      ]);
      setVouches((vv.data ?? []) as Vouch[]);
      setCheckins(((ck.data ?? []) as { member_id: string }[]).map((x) => x.member_id));
    }
    const { data: r } = await db.from('crew_requests')
      .select('id, requester_id, name, city_id, city:cities(name), instagram, member_count, status').order('created_at', { ascending: false });
    setRequests((r ?? []) as unknown as Request[]);
    // meus convites pro app ainda não usados (o master vê os da campanha: até 100)
    const { data: inv } = await db.from('invites').select('code, expires_at')
      .eq('created_by', profile.id).eq('kind', 'app').is('used_at', null).gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(profile.is_master ? 100 : 10);
    setOpenInvites((inv ?? []) as OpenInvite[]);
    const [jr, dir, cr, cv] = await Promise.all([
      db.rpc('my_crews_join_requests'), db.rpc('crew_directory'), db.rpc('can_register_crew'), db.rpc('my_convoys'),
    ]);
    setConvoys((cv.data ?? []) as typeof convoys);
    setJoinRequests((jr.data ?? []) as JoinRequest[]);
    setDirectory((dir.data ?? []) as DirCrew[]);
    setCanRegister(cr.data === true);
    const { data: mc } = await db.rpc('master_contact');
    const names = (mc ?? []) as { username: string }[];
    setMaster(profile.is_master ? null : names[0]?.username ?? null);
    if (profile.is_master) {
      const { data: fc } = await db.rpc('master_founder_codes');
      setFounderCodes((fc ?? []) as FounderCode[]);
    }
  }, [profile, selected]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const current = mine.find((m) => m.crews.id === selected);
  const view: Tab = tab ?? (mine.length || canRegister ? 'minha' : profile?.is_master ? 'adm' : 'descobrir');
  const isAdmin = current?.status === 'verified' && (current.role === 'founder' || current.role === 'admin');
  const isStaff = isAdmin || (current?.status === 'verified' && current.role === 'staff');
  const isFounder = current?.status === 'verified' && current.role === 'founder';
  const isVerified = current?.status === 'verified';
  const verifiedAnywhere = mine.some((m) => m.status === 'verified');
  const accent = current ? readableAccent(current.crews.color) : colors.neon;
  const myOpenRequest = requests.find((r) => r.requester_id === profile?.id && (r.status === 'pending' || r.status === 'more_info'));
  const crewRequests = joinRequests.filter((r) => !current || r.crew_id === current.crews.id);
  const crewConvoys = current ? convoys.filter((c) => c.crew_id === current.crews.id) : [];
  const pendingMembers = members.filter((m) => m.status === 'pending');
  const pendingCrewRequests = requests.filter((r) => r.status === 'pending' || r.status === 'more_info');

  async function call(fn: string, args: Record<string, unknown>) {
    setError(null);
    const { data, error: e } = await db.rpc(fn, args);
    if (e) { setError(friendlyError(e)); return null; }
    await load();
    return data;
  }

  async function newInvite() {
    const code = await call('create_invite', { p_kind: 'app' });
    if (code) { setInvite(code as string); refreshProfile(); }
  }

  async function sendRequest() {
    if (!profile) return;
    setError(null);
    const { error: e } = await db.from('crew_requests').insert({
      requester_id: profile.id, name: form.name.trim(), city_name: form.city.trim(),
      instagram: form.instagram.trim() || null, member_count: Number(form.count) || 1, accepts_video_call: true,
    });
    if (e) setError(friendlyError(e)); else { setFormSent(true); load(); }
  }

  const tabs: { v: Tab; l: string; badge?: number }[] = [
    { v: 'minha', l: 'Minha equipe', badge: joinRequests.length },
    { v: 'descobrir', l: 'Descobrir' },
    { v: 'eventos', l: 'Eventos' },
    ...(profile?.is_master ? [{ v: 'adm' as Tab, l: 'Adm', badge: pendingCrewRequests.length }] : []),
  ];

  return (
    <Screen>
      <Title>Equipes</Title>
      <Segments tabs={tabs} value={view} onChange={setTab} />
      <ErrorText>{error}</ErrorText>
      {view === 'descobrir' && <CrewDirectory crews={directory} onChanged={load} />}
      {view === 'eventos' && <EventsBoard />}

      {view === 'minha' && <>
        {mine.length > 1 && (
          <Pills options={mine.map((m) => ({ value: m.crews.id, label: m.crews.name }))}
                 value={selected ?? ''} onChange={(v) => { setSelected(v); setInvite(null); }} />
        )}

        {/* ---------- cartão da equipe ---------- */}
        {current ? (
          <Pressable onPress={() => router.push({ pathname: '/equipe/[id]', params: { id: current.crews.id } })} accessibilityRole="link"
                     accessibilityLabel={`Abrir a página da ${current.crews.name}`}
                     style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: corner.card,
                                                borderWidth: 1, borderColor: accent, backgroundColor: pressed ? colors.panelAlt : colors.panel })}>
            <Avatar username={current.crews.name} avatarKey={current.crews.avatar_key} size={60} ring={accent} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: colors.text, fontSize: 21, fontWeight: '800' }} numberOfLines={1}>{current.crews.name}</Text>
              <Mono color={accent}>{ROLE[current.role] ?? current.role.toUpperCase()} · {current.status === 'verified' ? 'VERIFICADO' : 'EM VERIFICAÇÃO'}</Mono>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                {members.filter((m) => m.status === 'verified').length} membros{pendingMembers.length ? ` · ${pendingMembers.length} em verificação` : ''}
              </Text>
            </View>
            <Text style={{ color: accent, fontSize: 22 }}>›</Text>
          </Pressable>
        ) : (
          <Card>
            <Body>Você ainda não está em nenhuma equipe.</Body>
            <Body dim>Ache a sua em Descobrir e peça pra entrar. Quem aprova é o fundador da equipe.</Body>
            <Button title="Ver as equipes da cena" onPress={() => setTab('descobrir')} />
          </Card>
        )}

        {current?.status === 'pending' && (
          <Card accent={colors.warn}>
            <Label>Falta pouco pra ser verificado</Label>
            <Body dim>Membros da equipe confirmam que te conhecem e um admin escaneia seu QR num encontro. Até lá você não vê a localização da equipe.</Body>
            <Button title="Mostrar meu QR de check-in" color={current.crews.color} shape={current.crews.button_shape}
                    onPress={() => router.push({ pathname: '/meu-qr', params: { crew: current.crews.id, nome: current.crews.name } })} />
          </Card>
        )}

        {/* ---------- atalhos ---------- */}
        {(current || verifiedAnywhere) && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {current && isStaff && <Tile icon="calendar" label="Criar evento" accent={accent}
                                         onPress={() => router.push({ pathname: '/evento-novo', params: { crew: current.crews.id } })} />}
            {current && isStaff && <Tile icon="flag" label="Começar comboio" accent={accent}
                                         onPress={() => router.push({ pathname: '/comboio-novo', params: { crew: current.crews.id } })} />}
            {((current && isStaff) || profile?.is_master) && <Tile icon="ticket" label="Modo evento (convites)" accent={accent}
                                         onPress={() => router.push('/convite-evento' as never)} />}
            {current && isStaff && <Tile icon="check" label="Check-in (QR)" accent={accent}
                                         onPress={() => router.push({ pathname: '/escanear', params: { crew: current.crews.id } })} />}
            {current && isAdmin && <Tile icon="chart" label="Números da equipe" accent={accent} onPress={() => router.push('/numeros-equipe' as never)} />}
            {verifiedAnywhere && <Tile icon="ticket" label="Convidar pro app" accent={accent} onPress={newInvite} />}
            <Tile icon="trophy" label="Ranks" accent={accent} onPress={() => router.push('/ranks')} />
          </View>
        )}
        {invite && <InviteCard code={invite} kind="app" accent={accent} />}

        {/* ---------- o que pede ação começa aberto ---------- */}
        {crewRequests.length > 0 && (
          <Section title="Pedidos pra entrar" icon="user" badge={crewRequests.length} defaultOpen accent={accent}>
            <Body dim>Você responde por quem aprovar. Depois a pessoa ainda passa pela verificação (confirmações + check-in).</Body>
            {crewRequests.map((r) => (
              <View key={r.id} style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar username={r.username} avatarKey={r.avatar_key} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.holo, fontSize: 16, fontWeight: '700' }} accessibilityRole="link"
                          onPress={() => router.push({ pathname: '/perfil/[username]', params: { username: r.username } })}>@{r.username}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 13 }} numberOfLines={1}>
                      {r.car ? r.car : 'Sem carro na garagem'}{r.crews_in > 0 ? ` · verificado em ${r.crews_in} ${r.crews_in === 1 ? 'equipe' : 'equipes'}` : ''}
                    </Text>
                  </View>
                </View>
                {r.message ? <Body>“{r.message}”</Body> : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Button title="Aprovar" color={current?.crews.color} onPress={() => call('decide_join_request', { p_request: r.id, p_decision: 'approved' })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="Recusar" variant="secondary" color={colors.danger}
                            onPress={() => call('decide_join_request', { p_request: r.id, p_decision: 'rejected' })} />
                  </View>
                </View>
              </View>
            ))}
          </Section>
        )}

        {current && crewConvoys.length > 0 && (
          <Section title="Comboios rodando" icon="flag" count={crewConvoys.length} defaultOpen accent={accent}>
            {crewConvoys.map((c) => (
              <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/comboio/[id]', params: { id: c.id } })}
                         style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1,
                                                    borderColor: c.joined ? accent : colors.line, backgroundColor: pressed ? colors.panelAlt : colors.bg })}>
                <IconBadge name="flag" size={40} color={accent} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{c.title}</Text>
                  <Text style={{ color: colors.textDim, fontSize: 13 }} numberOfLines={1}>
                    {c.dest_name ?? 'Destino no mapa'} · {c.members} {c.members === 1 ? 'carro' : 'carros'} · @{c.created_by}
                  </Text>
                </View>
                <Mono color={c.joined ? accent : colors.holo}>{c.joined ? 'VOCÊ ESTÁ' : 'ENTRAR'}</Mono>
              </Pressable>
            ))}
          </Section>
        )}

        {/* ---------- o resto fica fechado ---------- */}
        {current && members.length > 0 && (
          <Section title="Membros" icon="users" count={members.length} accent={accent}
                   badge={isVerified ? pendingMembers.filter((m) => m.user_id !== profile?.id && !vouches.some((v) => v.member_id === m.user_id && v.voucher_id === profile?.id)).length : 0}
                   right={<AvatarStack members={members} />}>
            {members.map((m) => (
              <View key={m.user_id} style={{ gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar username={m.profiles.username} avatarKey={m.profiles.avatar_key} size={36} />
                  <Text style={{ flex: 1, color: colors.text, fontWeight: '700' }} accessibilityRole="link"
                        onPress={() => router.push({ pathname: '/perfil/[username]', params: { username: m.profiles.username } })}>
                    @{m.profiles.username}
                  </Text>
                  <Mono color={m.status === 'verified' ? accent : colors.warn}>
                    {m.status === 'verified' ? `${ROLE[m.role] ?? m.role.toUpperCase()} · ${m.xp} XP` : 'EM VERIFICAÇÃO'}
                  </Mono>
                </View>
                {isFounder && m.status === 'verified' && m.role !== 'founder' && (
                  <Pills options={[{ value: 'member', label: 'Membro' }, { value: 'staff', label: 'Staff' }, { value: 'admin', label: 'Admin' }]}
                         value={m.role}
                         onChange={(r) => call('set_member_role', { p_crew: selected, p_member: m.user_id, p_role: r })} />
                )}
                {m.status === 'pending' && (() => {
                  const pr = verificationProgress(m.user_id, profile?.id, members, vouches, checkins);
                  const msg = vouchMsg?.id === m.user_id ? vouchMsg : null;
                  return (
                    <View style={{ gap: 8 }}>
                      <Text style={{ color: colors.textDim, fontSize: 13, lineHeight: 18 }}>
                        {`Confirmações ${pr.have} de ${pr.needed}${pr.have >= pr.needed ? ' ✓' : ''} · Check-in ${pr.checkedIn ? 'feito ✓' : 'pendente'}`}
                        {'\n'}{pr.missing}
                      </Text>
                      {m.user_id !== profile?.id && isVerified && (pr.iVouched ? (
                        <Text style={{ color: accent, fontSize: 14, fontWeight: '700' }}>Você já confirmou que conhece ✓</Text>
                      ) : (
                        <Button title="Confirmo que conheço" variant="secondary" color={current.crews.color}
                                onPress={async () => {
                                  setVouchMsg(null);
                                  const { data, error: e } = await db.rpc('vouch_member', { p_crew: selected, p_member: m.user_id });
                                  if (e) { setVouchMsg({ id: m.user_id, text: friendlyError(e), bad: true }); return; }
                                  setVouchMsg({ id: m.user_id, text: data === 'verified'
                                    ? `Pronto! @${m.profiles.username} agora é verificado.`
                                    : 'Confirmação registrada. Agora falta o que está escrito acima.' });
                                  await load();
                                }} />
                      ))}
                      {m.user_id !== profile?.id && isStaff && !pr.checkedIn && (
                        <Button title="Fazer check-in (escanear QR)" variant="secondary" color={current.crews.color}
                                onPress={() => router.push({ pathname: '/escanear', params: { crew: current.crews.id } })} />
                      )}
                      {m.user_id === profile?.id && !pr.checkedIn && (
                        <Button title="Mostrar meu QR pro check-in" variant="secondary" color={current.crews.color}
                                onPress={() => router.push({ pathname: '/meu-qr', params: { crew: current.crews.id, nome: current.crews.name } })} />
                      )}
                      {msg && (
                        <Text style={{ color: msg.bad ? colors.danger : accent, fontSize: 14 }} accessibilityLiveRegion="polite">{msg.text}</Text>
                      )}
                    </View>
                  );
                })()}
              </View>
            ))}
          </Section>
        )}

        {(verifiedAnywhere || profile?.is_master) && (
          <Section title="Convites pro app" icon="ticket" accent={accent}
                   right={profile?.is_master ? <Mono color={colors.neon}>ILIMITADO</Mono> : <Mono color={colors.textDim}>{`${profile?.invites_left ?? 0} RESTANDO`}</Mono>}>
            <Body dim>O convite só dá acesso ao app (vale 7 dias, uma pessoa). Lá dentro a pessoa pede pra entrar na equipe e o fundador aprova. Você responde por quem convidar.</Body>
            <Button title="Gerar convite" color={current?.crews.color} onPress={newInvite} />
            {openInvites.filter((i) => i.code !== invite).slice(0, 5).map((i) => (
              <InviteCard key={i.code} code={i.code} kind="app" expiresAt={i.expires_at} accent={accent} />
            ))}
          </Section>
        )}

        {current && isAdmin && (
          <Section title="Tema da equipe" icon="edit" accent={accent}
                   right={<View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: current.crews.color }} />}>
            <Body dim>Cor</Body>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {THEME_COLORS.map((c) => {
                const on = current.crews.color.toUpperCase() === c;
                return (
                  <Pressable key={c} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`Cor ${c}`}
                             onPress={() => call('set_crew_theme', { p_crew: selected, p_color: c, p_shape: current.crews.button_shape })}
                             style={{ width: 44, height: 44, borderRadius: 22, borderWidth: on ? 3 : 1,
                                      borderColor: on ? colors.text : colors.line, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c }} />
                  </Pressable>
                );
              })}
            </View>
            <Body dim>Formato dos botões</Body>
            <Pills options={SHAPES.map((x) => ({ value: x.v, label: x.l }))}
                   value={current.crews.button_shape}
                   onChange={(s) => call('set_crew_theme', { p_crew: selected, p_color: current.crews.color, p_shape: s })} />
            <Body dim>Avisos de blitz, buraco e lombada continuam laranja pra todo mundo.</Body>
          </Section>
        )}

        {canRegister && (
          <Section title="Registrar minha equipe" icon="flag" defaultOpen={!mine.length}>
            {formSent || myOpenRequest
              ? <Body dim>Pedido enviado. O Adm Master vai olhar as provas e marcar uma chamada de vídeo.</Body>
              : <>
                  <Body dim>Toda equipe é liberada pelo Adm Master. Mostra que ela existe de verdade.</Body>
                  <Field label="Nome da equipe" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
                  <Field label="Cidade" value={form.city} placeholder="Ex.: Campinas, Recife, Curitiba…"
                         onChangeText={(v) => setForm({ ...form, city: v })} />
                  <Field label="Instagram da equipe" value={form.instagram} autoCapitalize="none"
                         onChangeText={(v) => setForm({ ...form, instagram: v })} />
                  <Field label="Quantos membros" value={form.count} keyboardType="number-pad"
                         onChangeText={(v) => setForm({ ...form, count: v.replace(/\D/g, '') })} />
                  <Button title="Enviar pro Adm Master" onPress={sendRequest} disabled={form.name.trim().length < 2 || form.city.trim().length < 2} />
                </>}
          </Section>
        )}

        {master && (
          <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19 }}>
            Adm Master: @{master}. Só donos de equipe veem isso. Fale com ele pra liberar equipe ou resolver problema.
          </Text>
        )}
      </>}

      {view === 'adm' && profile?.is_master && (
        <AdmPanel founderCodes={founderCodes} requests={pendingCrewRequests} founderInvite={founderInvite} openInvites={openInvites}
                  onFounderInvite={async () => { const code = await call('create_invite', { p_kind: 'founder' }); if (code) setFounderInvite(code as string); }}
                  onBatch={async (count, days) => { await call('create_invites_batch', { p_count: count, p_days: days }); }}
                  onReview={(id, decision) => call('review_crew_request', { p_request: id, p_decision: decision, p_note: null })}
                  router={router} />
      )}
    </Screen>
  );
}

/** Painel do Adm Master: convites da campanha (em lote), códigos de fundador e equipes pedidas. */
function AdmPanel({ founderCodes, requests, founderInvite, openInvites, onFounderInvite, onBatch, onReview, router }: {
  founderCodes: FounderCode[]; requests: Request[]; founderInvite: string | null; openInvites: OpenInvite[];
  onFounderInvite: () => void; onBatch: (count: number, days: number) => Promise<void>;
  onReview: (id: string, decision: 'approved' | 'more_info' | 'rejected') => void; router: ReturnType<typeof useRouter>;
}) {
  const [count, setCount] = useState(20);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const free = founderCodes.filter((f) => !f.used_at).length;

  async function copyAll() {
    const text = openInvites.map((i) => `${i.code}  ${inviteLink(i.code)}`).join('\n');
    setMsg((await copyText(text)) ? `${openInvites.length} convites copiados (código + link). Cola na planilha ou nas DMs.` : 'Não deu pra copiar: segure nos códigos.');
  }

  return (
    <>
      <Section title="Equipes pedidas" icon="users" badge={requests.length} defaultOpen={requests.length > 0}>
        {requests.length === 0 && <Body dim>Nenhum pedido de equipe esperando.</Body>}
        {requests.map((r) => (
          <View key={r.id} style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{r.name}</Text>
            <Body dim>{r.city?.name ?? r.city_id} · {r.member_count} membros · {r.instagram ?? 'sem Instagram'}</Body>
            <Button title="Aprovar" onPress={() => onReview(r.id, 'approved')} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Pedir mais provas" variant="secondary" onPress={() => onReview(r.id, 'more_info')} /></View>
              <View style={{ flex: 1 }}><Button title="Recusar" variant="secondary" color={colors.danger} onPress={() => onReview(r.id, 'rejected')} /></View>
            </View>
          </View>
        ))}
      </Section>

      <Section title="Convites da campanha" icon="ticket" count={openInvites.length} right={<Mono color={colors.neon}>ILIMITADO</Mono>}>
        <Body dim>Pra campanha (ex.: quem seguir no Instagram ganha acesso antecipado): gere vários de uma vez. Cada um vale pra uma pessoa, por 30 dias.</Body>
        <Pills options={[10, 20, 50, 100].map((n) => ({ value: n, label: `${n}` }))} value={count} onChange={setCount} />
        <Button title={`Gerar ${count} convites`} loading={busy}
                onPress={async () => { setBusy(true); setMsg(null); await onBatch(count, 30); setBusy(false); setMsg(`${count} convites novos prontos.`); }} />
        {openInvites.length > 0 && <Button title={`Copiar todos (${openInvites.length})`} variant="secondary" onPress={copyAll} />}
        {msg && <Text style={{ color: colors.textDim, fontSize: 13 }}>{msg}</Text>}
        {openInvites.slice(0, 30).map((i) => (
          <View key={i.code} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 34 }}>
            <Text selectable style={{ color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: 1 }}>{i.code}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>até {new Date(i.expires_at).toLocaleDateString('pt-BR')}</Text>
          </View>
        ))}
        {openInvites.length > 30 && <Body dim>+ {openInvites.length - 30} (o "Copiar todos" leva todos).</Body>}
      </Section>

      <Section title="Códigos de fundador" icon="flag" count={founderCodes.length} right={<Mono color={colors.textDim}>{`${free} LIVRES`}</Mono>}>
        <Body dim>Pra quem vai registrar uma equipe nova. Não vence. O fundador começa com 30 convites pro app.</Body>
        <Button title="Gerar convite de fundador" onPress={onFounderInvite} />
        {founderInvite && <InviteCard code={founderInvite} kind="founder" />}
        {founderCodes.map((f) => {
          const isFree = !f.used_at;
          const status = isFree ? 'LIVRE · NÃO VENCE'
            : f.crew_name ? `EQUIPE ${f.crew_name.toUpperCase()}${f.crew_status === 'suspended' ? ' · SUSPENSA' : ''}`
            : f.request_name ? `PEDIDO "${f.request_name.toUpperCase()}" ${f.request_status === 'more_info' ? '· PEDI MAIS PROVAS' : f.request_status === 'rejected' ? '· RECUSADO' : '· ESPERANDO'}`
            : 'AINDA SEM PEDIDO DE EQUIPE';
          return (
            <View key={f.code} style={{ gap: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700', letterSpacing: 1 }} selectable>{f.code}</Text>
                <Mono color={isFree ? colors.neon : colors.textDim}>{isFree ? 'LIVRE' : `@${f.used_by ?? '—'}`}</Mono>
              </View>
              <Mono color={f.crew_name ? colors.neon : colors.textDim}>{status}</Mono>
              {f.crew_id && (
                <Text style={{ color: colors.holo, fontWeight: '700', paddingVertical: 8 }} accessibilityRole="link"
                      onPress={() => router.push({ pathname: '/equipe/[id]', params: { id: f.crew_id! } })}>Abrir equipe ›</Text>
              )}
            </View>
          );
        })}
      </Section>
    </>
  );
}

function AvatarStack({ members }: { members: Member[] }) {
  const shown = members.filter((m) => m.status === 'verified').slice(0, 4);
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((m, i) => (
        <View key={m.user_id} style={{ marginLeft: i ? -10 : 0 }}>
          <Avatar username={m.profiles.username} avatarKey={m.profiles.avatar_key} size={26} ring={colors.panel} />
        </View>
      ))}
    </View>
  );
}

function Segments({ tabs, value, onChange }: { tabs: { v: Tab; l: string; badge?: number }[]; value: Tab; onChange: (v: Tab) => void }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.panel, borderRadius: 999, borderWidth: 1, borderColor: colors.line, padding: 4 }}
          accessibilityRole="tablist">
      {tabs.map((o) => {
        const on = o.v === value;
        return (
          <Pressable key={o.v} onPress={() => onChange(o.v)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                     style={{ flex: o.v === 'adm' ? 0.7 : 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                              flexDirection: 'row', gap: 6, backgroundColor: on ? colors.neon : 'transparent', paddingHorizontal: 4 }}>
            <Text style={{ color: on ? colors.ink : colors.textDim, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>{o.l}</Text>
            {!!o.badge && (
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{o.badge}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

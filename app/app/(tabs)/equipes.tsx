// Equipes, organizada em abas: Minha equipe | Descobrir | Eventos (| Adm, só pro Adm Master).
// Minha equipe: cartão da equipe, atalhos (página, evento, comboio, check-in, convidar, ranks) e seções que abrem e
// fecham: comboios, membros, convites e tema. O que pede ação agora começa aberto.
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FOUNDER_TUTORIAL_KEY } from '../../src/lib/tutorial.ts';
import { Body, Button, Card, ErrorText, Field, Label, Mono, Pills, Screen, Title } from '../../src/components/ui';
import { db } from '../../src/lib/db';
import { useSession } from '../../src/lib/session';
import { friendlyError } from '../../src/lib/errors.ts';
import { readableAccent } from '../../src/lib/contrast.ts';
import { copyText, inviteLink } from '../../src/lib/share';
import { colors, corner, type ButtonShape } from '../../src/theme/tokens.ts';
import { InviteCard } from '../../src/components/InviteCard';
import { InviteCodeRow } from '../../src/components/InviteCodeRow';
import { Avatar } from '../../src/components/Avatar';
import { CrewCover, CrewLogo } from '../../src/components/CrewArt';
import { photoUrl } from '../../src/lib/photos';
import { CrewDirectory, type DirCrew } from '../../src/components/CrewDirectory';
import { EventsBoard } from '../../src/components/EventsBoard';
import { IconBadge } from '../../src/components/Icon';
import { Section, Tile } from '../../src/components/Section';
import { verificationProgress, type Vouch } from '../../src/lib/verification.ts';

interface Crew { id: string; name: string; color: string; button_shape: ButtonShape; city_id: string; avatar_key: string | null; cover_key?: string | null }
interface MyMembership { role: 'founder' | 'admin' | 'staff' | 'member'; status: 'pending' | 'verified'; crews: Crew }
interface Member { user_id: string; role: string; status: string; xp: number; profiles: { username: string; avatar_key: string | null } }
interface MasterInvite { code: string; label: string | null; max_uses: number; uses: number; expires_at: string; created_at: string; users: { username: string; at: string }[] }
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
  const [masterInvites, setMasterInvites] = useState<MasterInvite[]>([]);
  const [founderInvite, setFounderInvite] = useState<string | null>(null);
  const [founderCodes, setFounderCodes] = useState<FounderCode[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [directory, setDirectory] = useState<DirCrew[]>([]);
  const [canRegister, setCanRegister] = useState(false);
  const [unlimited, setUnlimited] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const [convoys, setConvoys] = useState<{ id: string; crew_id: string; title: string; dest_name: string | null; members: number;
                                           joined: boolean; created_by: string }[]>([]);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await db.from('crew_members')
      .select('role, status, crews(id, name, color, button_shape, city_id, avatar_key, cover_key)').eq('user_id', profile.id);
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
    // fundador e master geram sem limite (unlimited_invites)
    const { data: unl } = await db.rpc('unlimited_invites');
    const noLimit = profile.is_master || unl === true;
    setUnlimited(noLimit);
    const { data: inv } = await db.from('invites').select('code, expires_at')
      .eq('created_by', profile.id).eq('kind', 'app').is('used_at', null).gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(noLimit ? 100 : 10);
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
      const { data: mi } = await db.rpc('master_invites');
      setMasterInvites((mi ?? []) as MasterInvite[]);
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
  const founderAnywhere = mine.some((m) => m.status === 'verified' && m.role === 'founder');
  const openFounderGuide = () => router.push({ pathname: '/tutorial', params: { guia: 'fundador' } } as never);
  // fundador: o guia de convites abre sozinho uma vez (depois fica no atalho "Como convidar")
  useEffect(() => {
    if (!founderAnywhere) return;
    let alive = true;
    AsyncStorage.getItem(FOUNDER_TUTORIAL_KEY).then(async (v) => {
      if (!alive || v) return;
      await AsyncStorage.setItem(FOUNDER_TUTORIAL_KEY, '1');   // abre uma vez só, mesmo se fechar no meio
      openFounderGuide();
    }).catch(() => {});
    return () => { alive = false; };
  }, [founderAnywhere]);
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
    { v: 'minha', l: 'Minha equipe' },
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
                     style={({ pressed }) => ({ borderRadius: corner.card, borderWidth: 1, borderColor: accent, overflow: 'hidden',
                                                backgroundColor: pressed ? colors.panelAlt : colors.panel })}>
            <CrewCover name={current.crews.name} color={current.crews.color} accent={accent} uri={photoUrl(current.crews.cover_key ?? null)} height={120} fontSize={40} />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 14, marginTop: -34 }}>
              <CrewLogo name={current.crews.name} accent={accent} uri={photoUrl(current.crews.avatar_key)} size={68} />
              <View style={{ flex: 1, paddingBottom: 4 }}>
                <Text style={{ color: colors.text, fontSize: 21, fontWeight: '800' }} numberOfLines={1}>{current.crews.name}</Text>
              </View>
              <Text style={{ color: accent, fontSize: 24, paddingBottom: 4 }}>›</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 14, paddingTop: 10 }}>
              <View style={{ borderRadius: 999, borderWidth: 1, borderColor: accent, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Mono color={accent}>{ROLE[current.role] ?? current.role.toUpperCase()}</Mono>
              </View>
              <View style={{ borderRadius: 999, backgroundColor: colors.panelAlt, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ color: colors.textDim, fontSize: 13, fontWeight: '600' }}>
                  {members.length} {members.length === 1 ? 'membro' : 'membros'}
                </Text>
              </View>
              {crewConvoys.length > 0 && (
                <View style={{ borderRadius: 999, backgroundColor: colors.panelAlt, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ color: accent, fontSize: 13, fontWeight: '700' }}>{crewConvoys.length} {crewConvoys.length === 1 ? 'comboio rodando' : 'comboios rodando'}</Text>
                </View>
              )}
            </View>
          </Pressable>
        ) : (
          <Card>
            <Body>Você ainda não está em nenhuma equipe.</Body>
            <Body dim>Ache a sua em Descobrir e toque em Entrar. É direto, sem esperar aprovação.</Body>
            <Button title="Ver as equipes da cena" onPress={() => setTab('descobrir')} />
          </Card>
        )}

        {/* ---------- quem vê meu carro no mapa ---------- */}
        {profile && current && (
          <Pressable onPress={() => router.push('/visibilidade' as never)} accessibilityRole="button"
                     accessibilityLabel="Mudar quem vê meu carro no mapa"
                     style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: corner.card,
                                                borderWidth: 1, borderColor: profile.visibility === 'ghost' ? colors.warn : colors.line,
                                                backgroundColor: pressed ? colors.panelAlt : colors.panel })}>
            <IconBadge name="pin" color={profile.visibility === 'ghost' ? colors.warn : accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
                {profile.visibility === 'ghost' ? 'Você está no modo Fantasma' : profile.visibility === 'crew' ? 'Sua equipe vê seu carro no mapa' : 'Seu carro aparece na Cena ao vivo'}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                {profile.visibility === 'ghost' ? 'Ninguém te vê no mapa. Toque pra aparecer pra galera.' : 'Toque pra mudar quem te vê.'}
              </Text>
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 22 }}>›</Text>
          </Pressable>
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
            {founderAnywhere && <Tile icon="help" label="Como convidar" accent={accent} onPress={openFounderGuide} />}
            <Tile icon="trophy" label="Ranks" accent={accent} onPress={() => router.push('/ranks')} />
          </View>
        )}
        {invite && <InviteCard code={invite} kind="app" accent={accent} />}

        {/* ---------- o que pede ação começa aberto ---------- */}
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
              </View>
            ))}
          </Section>
        )}

        {(verifiedAnywhere || profile?.is_master) && (
          <Section title="Convites pro app" icon="ticket" accent={accent}
                   right={unlimited ? <Mono color={colors.neon}>ILIMITADO</Mono> : <Mono color={colors.textDim}>{`${profile?.invites_left ?? 0} RESTANDO`}</Mono>}>
            <Body dim>O convite só dá acesso ao app (vale 7 dias, uma pessoa). Lá dentro a pessoa pede pra entrar na equipe e o fundador aprova. Você responde por quem convidar.</Body>
            <Button title="Gerar convite" color={current?.crews.color} onPress={newInvite} />
            {unlimited && !profile?.is_master && (
              <Text style={{ color: colors.textDim, fontSize: 15, lineHeight: 22 }}>
                Como fundador, você gera quantos convites quiser. Toque no QR na frente do código pra mostrar.{' '}
                <Text style={{ color: accent, fontWeight: '700' }} accessibilityRole="link" onPress={openFounderGuide}>Ver o passo a passo ›</Text>
              </Text>
            )}
            {openInvites.filter((i) => i.code !== invite).slice(0, unlimited ? 30 : 5).map((i) => (
              <InviteCodeRow key={i.code} code={i.code} accent={accent}
                             right={<Text style={{ color: colors.textMuted, fontSize: 12 }}>até {new Date(i.expires_at).toLocaleDateString('pt-BR')}</Text>} />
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
        <AdmPanel founderCodes={founderCodes} requests={pendingCrewRequests} founderInvite={founderInvite} openInvites={openInvites} masterInvites={masterInvites}
                  onShared={async (max, days, label) => { const code = await call('create_shared_invite', { p_max: max, p_days: days, p_label: label || null }); return (code as string) ?? null; }}
                  onFounderInvite={async () => { const code = await call('create_invite', { p_kind: 'founder' }); if (code) setFounderInvite(code as string); }}
                  onBatch={async (count, days) => { await call('create_invites_batch', { p_count: count, p_days: days }); }}
                  onReview={(id, decision) => call('review_crew_request', { p_request: id, p_decision: decision, p_note: null })}
                  router={router} />
      )}
    </Screen>
  );
}

/** Painel do Adm Master: convites da campanha (em lote), códigos de fundador e equipes pedidas. */
function AdmPanel({ founderCodes, requests, founderInvite, openInvites, masterInvites, onShared, onFounderInvite, onBatch, onReview, router }: {
  founderCodes: FounderCode[]; requests: Request[]; founderInvite: string | null; openInvites: OpenInvite[];
  masterInvites: MasterInvite[]; onShared: (max: number, days: number, label: string) => Promise<string | null>;
  onFounderInvite: () => void; onBatch: (count: number, days: number) => Promise<void>;
  onReview: (id: string, decision: 'approved' | 'more_info' | 'rejected') => void; router: ReturnType<typeof useRouter>;
}) {
  const [count, setCount] = useState(20);
  const [sharedMax, setSharedMax] = useState(100);
  const [sharedText, setSharedText] = useState('100');
  const [countText, setCountText] = useState('20');
  const [sharedLabel, setSharedLabel] = useState('');
  const [sharedBusy, setSharedBusy] = useState(false);
  const [sharedCode, setSharedCode] = useState<string | null>(null);
  const shared = masterInvites.filter((i) => i.max_uses > 1);
  const singles = masterInvites.filter((i) => i.max_uses === 1);
  const singlesUsed = singles.filter((i) => i.uses > 0).length;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const free = founderCodes.filter((f) => !f.used_at).length;

  async function copyAll() {
    const text = openInvites.map((i) => `${i.code}  ${inviteLink(i.code)}`).join('\n');
    const ok = await copyText(text);
    setMsg(ok ? `${openInvites.length} convites copiados (código + link). Cola na planilha ou nas DMs.` : 'Não deu pra copiar: segure nos códigos.');
    if (!ok) throw new Error('copy');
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

      <Section title="Código único da campanha" icon="ticket" count={shared.length} defaultOpen
               right={<Mono color={colors.neon}>{`${shared.reduce((n, i) => n + i.uses, 0)} ENTRARAM`}</Mono>}>
        <Body dim>Um código só, que muita gente usa (ex.: o link do Instagram). Fecha sozinho quando chega no limite. Abaixo você vê quem já usou.</Body>
        <Pills options={[50, 100, 300, 1000].map((n) => ({ value: n, label: `${n}` }))} value={sharedMax}
               onChange={(n) => { setSharedMax(n); setSharedText(String(n)); }} />
        <Field label="Quantas pessoas podem usar (2 a 1000)" value={sharedText} keyboardType="number-pad"
               onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 4); setSharedText(d); setSharedMax(Math.min(1000, Math.max(2, Number(d) || 2))); }} />
        <Field label="Nome do código (opcional)" value={sharedLabel} onChangeText={setSharedLabel} placeholder="Ex.: Instagram, Royal Club" maxLength={60} />
        <Button title={`Criar código único pra ${sharedMax} pessoas`} loading={sharedBusy}
                onPress={async () => { setSharedBusy(true); const c = await onShared(sharedMax, 30, sharedLabel.trim()); setSharedBusy(false); if (c) { setSharedCode(c); setSharedLabel(''); } }} />
        {sharedCode && <InviteCard code={sharedCode} kind="app" />}
        {shared.map((i) => {
          const full = i.uses >= i.max_uses;
          const expired = new Date(i.expires_at).getTime() < Date.now();
          return (
            <View key={i.code} style={{ gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
              <InviteCodeRow code={i.code} used={full || expired}
                             right={<Mono color={full || expired ? colors.textDim : colors.neon}>{full ? 'CHEIO' : expired ? 'VENCIDO' : 'ABERTO'}</Mono>} />
              {i.label ? <Text style={{ color: colors.textDim, fontSize: 14 }}>{i.label}</Text> : null}
              <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
                <View style={{ width: `${Math.min(100, (i.uses / i.max_uses) * 100)}%`, height: 6, backgroundColor: colors.neon }} />
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                {i.uses} de {i.max_uses} usaram · vale até {new Date(i.expires_at).toLocaleDateString('pt-BR')}
              </Text>
              {i.users.length > 0 && (
                <Text style={{ color: colors.textDim, fontSize: 13, lineHeight: 19 }}>
                  ✓ {i.users.slice(-30).map((u) => `@${u.username}`).join('  ')}{i.users.length > 30 ? `  (+${i.users.length - 30} antes)` : ''}
                </Text>
              )}
              <Button title="Copiar código + link" variant="secondary" successText="Copiado"
                      onPress={async () => { if (!(await copyText(`${i.code}  ${inviteLink(i.code)}`))) throw new Error('copy'); }} />
            </View>
          );
        })}
      </Section>

      <Section title="Convites individuais" icon="ticket" count={singles.length} right={<Mono color={colors.neon}>{`${singlesUsed} USADOS`}</Mono>}>
        <Body dim>Pra campanha (ex.: quem seguir no Instagram ganha acesso antecipado): gere vários de uma vez. Cada um vale pra uma pessoa, por 30 dias.</Body>
        <Pills options={[10, 20, 50, 100].map((n) => ({ value: n, label: `${n}` }))} value={count}
               onChange={(n) => { setCount(n); setCountText(String(n)); }} />
        <Field label="Quantos convites (1 a 100)" value={countText} keyboardType="number-pad"
               onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 3); setCountText(d); setCount(Math.min(100, Math.max(1, Number(d) || 1))); }} />
        <Button title={`Gerar ${count} convites`} loading={busy}
                onPress={async () => { setBusy(true); setMsg(null); await onBatch(count, 30); setBusy(false); setMsg(`${count} convites novos prontos.`); }} />
        {openInvites.length > 0 && <Button title={`Copiar todos (${openInvites.length})`} variant="secondary" successText="Copiado" onPress={copyAll} />}
        {msg && <Text style={{ color: colors.textDim, fontSize: 13 }}>{msg}</Text>}
        {singles.slice(0, 40).map((i) => {
          const used = i.uses > 0;
          return (
            <InviteCodeRow key={i.code} code={i.code} used={used}
                           right={used
                             ? <Mono color={colors.neon}>{`✓ USADO · @${i.users[0]?.username ?? '—'}`}</Mono>
                             : <Text style={{ color: colors.textMuted, fontSize: 12 }}>livre até {new Date(i.expires_at).toLocaleDateString('pt-BR')}</Text>} />
          );
        })}
        {singles.length > 40 && <Body dim>+ {singles.length - 40} (o "Copiar todos" leva os livres).</Body>}
      </Section>

      <Section title="Códigos de fundador" icon="flag" count={founderCodes.length} right={<Mono color={colors.textDim}>{`${free} LIVRES`}</Mono>}>
        <Body dim>Pra quem vai registrar uma equipe nova. Não vence. O fundador gera convites pro app sem limite. Toque no QR na frente do código pra mostrar.</Body>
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
              <InviteCodeRow code={f.code} kind="founder" used={!isFree}
                             right={<Mono color={isFree ? colors.neon : colors.textDim}>{isFree ? 'LIVRE' : `@${f.used_by ?? '—'}`}</Mono>} />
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

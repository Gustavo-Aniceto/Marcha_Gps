// Ajude o desenvolvedor: Pix de R$ 10 (QR + copia e cola) e as vantagens vitalícias de quem apoia.
// O Pix vai direto pro banco do dono; depois a pessoa avisa por aqui e o Adm Master confere e libera o selo.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { Body, Button, Card, ErrorText, Field, Mono, Screen, Title } from '../src/components/ui';
import { Icon, IconBadge, type IconName } from '../src/components/Icon';
import { Avatar } from '../src/components/Avatar';
import { db } from '../src/lib/db';
import { useSession } from '../src/lib/session';
import { friendlyError } from '../src/lib/errors.ts';
import { copyText } from '../src/lib/share';
import { PIX_AMOUNT, SUPPORT_PERKS, brl, pixPayload } from '../src/lib/pix.ts';
import { colors, fonts } from '../src/theme/tokens.ts';

const GOLD = '#F5C451';
interface Wall { username: string; avatar_key: string | null; since: string }
interface Mine { since: string; show_in_wall: boolean }

export default function Apoie() {
  const router = useRouter();
  const { profile } = useSession();
  const [mine, setMine] = useState<Mine | null>(null);
  const [wall, setWall] = useState<Wall[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState('');
  const code = pixPayload();

  const load = useCallback(async () => {
    const [m, w] = await Promise.all([db.rpc('my_supporter').maybeSingle(), db.rpc('supporters_wall')]);
    setMine((m.data as Mine | null) ?? null);
    setWall((w.data ?? []) as Wall[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function copy() {
    const ok = await copyText(code);
    setMsg(ok ? 'Código Pix copiado. Cola no app do seu banco (Pix copia e cola).' : 'Segure no código pra copiar.');
    if (!ok) throw new Error('copy');
  }
  async function iPaid() {
    setBusy(true); setError(null); setMsg(null);
    const { error: e } = await db.rpc('send_feedback', { p_kind: 'elogio', p_body: `Já apoiei com o Pix de ${brl(PIX_AMOUNT)}. Pode liberar meu selo de apoiador!` });
    setBusy(false);
    if (e) { setError(friendlyError(e)); throw e; }
    setMsg('Avisei o dono do app! Ele confere o Pix e libera o seu selo; você recebe uma notificação.');
  }
  async function toggleWall() {
    if (!mine) return;
    const { error: e } = await db.rpc('set_wall_visibility', { p_show: !mine.show_in_wall });
    if (e) setError(friendlyError(e)); else load();
  }
  async function grant(add: boolean) {
    setBusy(true); setError(null); setMsg(null);
    const { error: e } = await db.rpc(add ? 'master_add_supporter' : 'master_remove_supporter', { p_username: who.trim().replace(/^@+/, '').toLowerCase() });
    setBusy(false);
    if (e) setError(friendlyError(e)); else { setMsg(add ? `@${who.trim().replace(/^@/, '')} agora é apoiador.` : 'Selo removido.'); setWho(''); load(); }
  }

  return (
    <Screen>
      <Title back sub="O Marcha GPS é feito por uma pessoa só">Ajude o desenvolvedor</Title>

      <Card style={{ gap: 10 }}>
        <Body>
          O app é grátis e vai continuar sendo. Se ele te ajuda, um Pix de {brl(PIX_AMOUNT)} paga servidor, mapa e vídeo, e dá tempo pra eu
          fazer novidade. Apoiar é opcional e <Text style={{ fontWeight: '800' }}>não muda nada</Text> no mapa, na sua privacidade, nos pontos ou nos avisos de segurança.
        </Body>
      </Card>

      {mine ? (
        <Card accent={GOLD} style={{ gap: 8 }}>
          <Mono color={GOLD}>APOIADOR VITALÍCIO</Mono>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Obrigado por apoiar o Marcha GPS!</Text>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Desde {new Date(mine.since).toLocaleDateString('pt-BR')}. As vantagens valem pra sempre.</Text>
          <Button title={mine.show_in_wall ? 'Meu nome aparece no mural (tocar pra sair)' : 'Fora do mural (tocar pra aparecer)'} variant="secondary" color={GOLD} onPress={toggleWall} />
        </Card>
      ) : (
        <Card style={{ gap: 12, alignItems: 'center' }}>
          <Mono>PIX · {brl(PIX_AMOUNT)}</Mono>
          <View style={{ padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF' }}>
            <QRCode value={code} size={200} backgroundColor="#FFFFFF" color="#0A0B0D" />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
            Abre o app do seu banco, escolhe Pix e aponta a câmera pro QR. O valor já vem preenchido.
          </Text>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
            Pix único de {brl(PIX_AMOUNT)}, sem renovação. O selo vale pra sempre.
          </Text>
          <View style={{ alignSelf: 'stretch', gap: 8 }}>
            <Button title="Copiar Pix copia e cola" successText="Copiado" onPress={copy} />
            <Button title="Já fiz o Pix" variant="secondary" successText="Aviso enviado" onPress={iPaid} />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }}>
            No banco vai aparecer o nome do dono do app antes de você confirmar. Depois do Pix, toque em "Já fiz o Pix": eu confiro e libero o selo.
          </Text>
        </Card>
      )}
      {msg && <Text style={{ color: colors.textDim, fontSize: 13 }} accessibilityLiveRegion="polite">{msg}</Text>}
      <ErrorText>{error}</ErrorText>

      <Card style={{ gap: 12 }}>
        <Mono>O QUE QUEM APOIA GANHA · PRA SEMPRE</Mono>
        {SUPPORT_PERKS.map((p) => (
          <View key={p.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <IconBadge name={p.icon as IconName} color={GOLD} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{p.title}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>{p.sub}{p.mode === 'manual' ? ' (eu combino com você)' : ''}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Card style={{ gap: 10 }}>
        <Mono>MURAL DOS APOIADORES</Mono>
        {wall === null ? <ActivityIndicator color={colors.neon} /> : wall.length === 0 ? (
          <Text style={{ color: colors.textMuted }}>Ainda ninguém. Que tal ser o primeiro?</Text>
        ) : wall.map((w) => (
          <Pressable key={w.username} onPress={() => router.push({ pathname: '/perfil/[username]', params: { username: w.username } })}
                     style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="button" accessibilityLabel={`Perfil de @${w.username}`}>
            <Avatar username={w.username} avatarKey={w.avatar_key} size={34} ring={GOLD} />
            <Text style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '700', flex: 1 }}>@{w.username}</Text>
            <Icon name="heartFill" size={16} color={GOLD} />
          </Pressable>
        ))}
      </Card>

      {profile?.is_master && (
        <Card style={{ gap: 10 }}>
          <Mono>ADM MASTER · LIBERAR APOIADOR</Mono>
          <Field label="@ da pessoa que fez o Pix" value={who} onChangeText={setWho} autoCapitalize="none" autoCorrect={false} placeholder="usuario" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button title="Dar selo (+5 convites)" disabled={!who.trim()} loading={busy} onPress={() => grant(true)} /></View>
            <View style={{ flex: 1 }}><Button title="Tirar selo" variant="secondary" disabled={!who.trim()} onPress={() => grant(false)} /></View>
          </View>
        </Card>
      )}
    </Screen>
  );
}

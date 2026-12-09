// Primeiro acesso: usa o código de convite e escolhe o nome de usuário.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Button, ErrorText, Field, Screen, Title } from '../../src/components/ui';
import { db } from '../../src/lib/db';
import { useSession } from '../../src/lib/session';
import { friendlyError } from '../../src/lib/errors.ts';
import { clearPendingInvite, formatInviteCode, loadPendingInvite } from '../../src/lib/pendingInvite';
import { missingInvite, partialInviteText } from '../../src/lib/pendingInviteText.ts';
import { cleanUsername, usernameProblem } from '../../src/lib/loginForm.ts';
import { NoInviteCard } from '../../src/components/NoInviteCard';
import { colors, corner } from '../../src/theme/tokens.ts';

export default function Convite() {
  const { refreshProfile, signOut, email } = useSession();
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromBefore, setFromBefore] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [noInvite, setNoInvite] = useState(false); // tentou entrar sem código

  // convite digitado antes do login: já vem preenchido
  useEffect(() => {
    loadPendingInvite().then((p) => { if (p) { setCode(p.code); setFromBefore(true); } setLoaded(true); });
  }, []);

  const problem = usernameProblem(username);

  async function redeem() {
    setError(null); setTouched(true);
    const partial = partialInviteText(code);
    if (partial) { setNoInvite(false); setError(partial); throw new Error(partial); }
    if (missingInvite(code)) { setNoInvite(true); throw new Error('sem convite'); }
    if (problem) throw new Error(problem);
    setNoInvite(false); setBusy(true);
    const { error: e } = await db.rpc('redeem_invite', { p_code: code, p_username: username });
    setBusy(false);
    if (e) { setError(friendlyError(e)); throw e; }
    await clearPendingInvite();
    await refreshProfile(); // o Gate leva pro cadastro/mapa
  }

  return (
    <Screen>
      <Title>{fromBefore ? 'Escolha seu nome' : 'Tem convite?'}</Title>
      {/* entrou sem convite: pode ser alguém que já era membro e usou outro e-mail */}
      {loaded && !fromBefore && (
        <View style={{ padding: 14, borderRadius: corner.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, gap: 6 }}>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
            Não achamos conta no Marcha GPS com {email ? <Text style={{ fontWeight: '700' }}>{email}</Text> : 'esse login'}.
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 19 }}>
            Já era membro? Saia e entre com o mesmo e-mail que você usava. É novo? Digite o código do seu convite.
          </Text>
        </View>
      )}
      <Body dim>
        O Marcha GPS mostra onde seu carro está, então cada pessoa entra pela mão de alguém da cena, que responde por ela.
        Depois de entrar, você pede pra entrar na sua equipe e o fundador dela aprova.
      </Body>
      {!fromBefore && (
        <Field label="Código de convite" value={code} onChangeText={(t) => { setCode(formatInviteCode(t)); setNoInvite(false); setError(null); }}
               autoCapitalize="characters" autoCorrect={false} placeholder="Ex.: 7B2E-4F9A" maxLength={9} />
      )}
      <Field label="Nome de usuário" value={username}
             onChangeText={(t) => { setUsername(cleanUsername(t)); setError(null); }} onBlur={() => setTouched(!!username)}
             autoCapitalize="none" autoCorrect={false} placeholder="ex.: vini.fixa" maxLength={24}
             returnKeyType="go" onSubmitEditing={() => { redeem().catch(() => {}); }}
             invalid={!!(touched && problem)} />
      {touched && problem
        ? <Text style={{ color: colors.danger, fontSize: 13 }}>{problem}</Text>
        : <Body dim>{username ? `Vai aparecer como @${username}.` : 'De 3 a 24 letras minúsculas, números, ponto ou _. É o @ que a galera vai ver.'}</Body>}
      <ErrorText>{error}</ErrorText>
      {noInvite && <NoInviteCard />}
      <Button title="Entrar no Marcha GPS" onPress={redeem} disabled={!!problem && touched} disabledReason={problem ?? undefined} />
      {fromBefore && (
        <Button title="Usar outro convite" variant="secondary" onPress={() => { setFromBefore(false); setCode(''); clearPendingInvite(); }} />
      )}
      <Button title="Sair e entrar com outra conta" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

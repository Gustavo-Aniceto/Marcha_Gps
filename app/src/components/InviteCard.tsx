// Código de convite em destaque, com Copiar, Enviar e QR (quem escaneia com a câmera cai no app já com o código).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Mono } from './ui';
import QRCode from 'react-native-qrcode-svg';
import { copyText, inviteLink, inviteMessage, shareText } from '../lib/share';
import { colors, fonts } from '../theme/tokens.ts';

export function InviteCard({ code, kind, accent = colors.neon, expiresAt }:
  { code: string; kind: 'founder' | 'app'; accent?: string; expiresAt?: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  return (
    <Card accent={accent}>
      <Mono color={accent}>{kind === 'founder' ? 'CÓDIGO DE FUNDADOR' : 'CONVITE PRO APP'}</Mono>
      <Text selectable style={{ color: colors.text, fontFamily: fonts.display, fontWeight: '800', fontSize: 34, letterSpacing: 3, textAlign: 'center', marginVertical: 6 }}>
        {code}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
        {kind === 'founder' ? 'Não vence · ' : expiresAt ? `Vale até ${new Date(expiresAt).toLocaleDateString('pt-BR')} · ` : 'Vale 7 dias · '}uma pessoa só
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
        <View style={{ flex: 1 }}>
          <Button title="Copiar" variant="secondary" color={accent} successText="Copiado" onPress={async () => {
            const ok = await copyText(code);
            setMsg(ok ? null : 'Segure no código pra copiar.');
            if (!ok) throw new Error('copy');
          }} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Enviar" color={accent} onPress={async () => {
            const r = await shareText(inviteMessage(code, kind));
            setMsg(r === 'copied' ? 'Mensagem copiada. Cola no WhatsApp.' : r === 'failed' ? 'Segure no código pra copiar.' : null);
          }} />
        </View>
      </View>
      <Button title={qr ? 'Esconder QR' : 'Mostrar QR pra escanear'} variant="secondary" color={accent} onPress={() => setQr((v) => !v)} />
      {qr && (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 6 }}>
          <View style={{ padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF' }}>
            <QRCode value={inviteLink(code)} size={200} backgroundColor="#FFFFFF" color="#0A0B0D" />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
            A pessoa aponta a câmera do celular: abre o Marcha GPS já com o convite.
          </Text>
        </View>
      )}
      {msg && <Text style={{ color: colors.textDim, fontSize: 13, textAlign: 'center' }}>{msg}</Text>}
    </Card>
  );
}

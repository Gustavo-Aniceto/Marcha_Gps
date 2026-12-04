// Linha de um código de convite nas listas: botãozinho de QR na frente do código.
// Tocou no QR, abre o QR grande logo abaixo: a pessoa aponta a câmera e cai no app já com o código.
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Icon } from './Icon';
import { copyText, inviteLink, inviteMessage, shareText } from '../lib/share';
import { colors } from '../theme/tokens.ts';

export function InviteCodeRow({ code, kind = 'app', right, used = false, accent = colors.neon }: {
  code: string; kind?: 'founder' | 'app'; right?: React.ReactNode; used?: boolean; accent?: string;
}) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, opacity: used ? 0.75 : 1 }}>
        {used ? <View style={{ width: 40 }} /> : (
          <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button"
                     accessibilityLabel={open ? `Esconder QR do convite ${code}` : `Mostrar QR do convite ${code}`}
                     hitSlop={4}
                     style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
                              backgroundColor: open ? accent : colors.panel, borderWidth: 1, borderColor: open ? accent : colors.line }}>
            <Icon name="qr" size={20} color={open ? colors.ink : accent} />
          </Pressable>
        )}
        <Text selectable style={{ flex: 1, color: used ? colors.textDim : colors.text, fontSize: 16, fontWeight: '700', letterSpacing: 1,
                                  textDecorationLine: used ? 'line-through' : 'none' }}>{code}</Text>
        {right}
      </View>
      {open && !used && (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 6 }}>
          <View style={{ padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF' }}>
            <QRCode value={inviteLink(code)} size={200} backgroundColor="#FFFFFF" color="#0A0B0D" />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
            Aponte a câmera do celular: abre o Marcha GPS já com este código.
          </Text>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Text style={{ color: accent, fontWeight: '700', paddingVertical: 8 }} accessibilityRole="button"
                  onPress={async () => setMsg((await copyText(`${code}  ${inviteLink(code)}`)) ? 'Código e link copiados.' : 'Segure no código pra copiar.')}>
              Copiar link
            </Text>
            <Text style={{ color: accent, fontWeight: '700', paddingVertical: 8 }} accessibilityRole="button"
                  onPress={async () => {
                    const r = await shareText(inviteMessage(code, kind));
                    setMsg(r === 'copied' ? 'Mensagem copiada. Cola no WhatsApp.' : r === 'failed' ? 'Segure no código pra copiar.' : null);
                  }}>
              Enviar
            </Text>
          </View>
          {msg && <Text style={{ color: colors.textDim, fontSize: 13 }}>{msg}</Text>}
        </View>
      )}
    </View>
  );
}

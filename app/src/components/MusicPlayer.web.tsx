// Spotify sem sair do mapa (navegador): a pessoa cola o link de uma playlist/música e o player oficial do
// Spotify toca aqui mesmo. Continua tocando com a janela fechada (só sai da tela). Pra ouvir a faixa
// inteira é preciso estar logado no Spotify neste navegador; senão o Spotify toca só um trecho.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { appUrl, embedHeight, embedUrl, linkProblem, parseSpotify, webUrl, type SpotifyRef } from '../lib/spotify.ts';
import { colors, corner } from '../theme/tokens.ts';

const KEY = 'marcha.spotify';

function loadSaved(): SpotifyRef | null {
  try { return parseSpotify(localStorage.getItem(KEY) ?? ''); } catch { return null; }
}

export function MusicPlayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [ref, setRef] = useState<SpotifyRef | null>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => { setRef(loadSaved()); }, []);

  const play = () => {
    const err = linkProblem(text);
    setProblem(err);
    if (err) return;
    const r = parseSpotify(text)!;
    try { localStorage.setItem(KEY, webUrl(r)); } catch { /* sem armazenamento: toca só agora */ }
    setRef(r); setText(''); setEditing(false);
  };
  const openApp = () => {
    // tenta o app do Spotify; se não abrir, vai pro site
    const target = ref ? appUrl(ref) : 'spotify:';
    window.location.href = target;
    setTimeout(() => { if (!document.hidden) window.open(ref ? webUrl(ref) : 'https://open.spotify.com', '_blank', 'noopener'); }, 900);
  };

  const showForm = !ref || editing;
  // fechado: sai da tela mas continua montado (a música não para)
  const box = open ? [s.sheet, { paddingBottom: Math.max(insets.bottom, 14) }] : [s.sheet, s.away];
  return (
    <>
      {open && <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Fechar música" />}
      <View style={box} accessibilityViewIsModal={open} pointerEvents={open ? 'auto' : 'none'}>
        <View style={s.grab} />
        <View style={s.head}>
          <Icon name="music" size={20} color={colors.neon} />
          <Text style={s.title} accessibilityRole="header">Música</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Voltar pro mapa" style={s.back}>
            <Text style={s.backText}>Voltar pro mapa</Text>
          </Pressable>
        </View>

        {ref && (
          <View style={{ height: embedHeight(ref), borderRadius: 14, overflow: 'hidden' }}>
            {React.createElement('iframe', {
              src: embedUrl(ref), width: '100%', height: embedHeight(ref), title: 'Spotify',
              style: { border: 0, borderRadius: 14 }, loading: 'eager',
              allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
            })}
          </View>
        )}

        {showForm ? (
          <View style={{ gap: 8 }}>
            <Text style={s.hint}>No Spotify, abra a playlist, música ou álbum → Compartilhar → Copiar link. Cole aqui:</Text>
            <TextInput style={s.input} value={text} onChangeText={(t) => { setText(t); setProblem(null); }} placeholder="https://open.spotify.com/…"
                       placeholderTextColor={colors.textMuted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Link do Spotify"
                       onSubmitEditing={play} returnKeyType="go" />
            {!!problem && <Text style={s.error}>{problem}</Text>}
            <Pressable onPress={play} style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={s.primaryText}>Tocar aqui</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setEditing(true)} accessibilityRole="button" style={s.link}>
            <Text style={s.linkText}>Trocar playlist ou música</Text>
          </Pressable>
        )}

        <Pressable onPress={openApp} accessibilityRole="button" style={s.secondary}>
          <Text style={s.secondaryText}>Abrir o app do Spotify</Text>
        </Pressable>
        {showForm && !ref && (
          <Text style={s.hint}>Dica: com o player aqui você troca de música e volta pro mapa sem sair do Marcha. Abrindo o app do Spotify, o mapa fica em segundo plano.</Text>
        )}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  backdrop: { position: 'fixed' as never, left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', zIndex: 90 },
  sheet: { position: 'fixed' as never, left: 0, right: 0, bottom: 0, zIndex: 91, maxWidth: 560, width: '100%', alignSelf: 'center' as never,
           backgroundColor: colors.panel, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.lineStrong,
           paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  away: { left: -10000, right: undefined as never, bottom: 0, opacity: 0, width: 400 },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lineStrong },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', flex: 1 },
  back: { minHeight: 44, justifyContent: 'center' },
  backText: { color: colors.holo, fontWeight: '700', fontSize: 14 },
  hint: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: corner.field, backgroundColor: colors.bg, color: colors.text, paddingHorizontal: 12, fontSize: 15 },
  error: { color: colors.danger, fontSize: 13 },
  primary: { minHeight: 48, borderRadius: 24, backgroundColor: colors.neon, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.ink, fontWeight: '800', fontSize: 15 },
  secondary: { minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  link: { minHeight: 40, justifyContent: 'center', alignItems: 'center' },
  linkText: { color: colors.holo, fontWeight: '700', fontSize: 14 },
});

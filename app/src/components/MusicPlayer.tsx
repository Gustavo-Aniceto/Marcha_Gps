// App nativo: só abre o app do Spotify (o player embutido existe no navegador).
import { useEffect } from 'react';
import { Linking } from 'react-native';

export function MusicPlayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    Linking.openURL('spotify:').catch(() => Linking.openURL('https://open.spotify.com').catch(() => {}));
    onClose();
  }, [open, onClose]);
  return null;
}

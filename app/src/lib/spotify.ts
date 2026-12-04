// Spotify dentro do mapa: aceita o link que a pessoa copia no Spotify e devolve o player embutido
// (página oficial /embed do Spotify) ou o endereço pra abrir o app. Lógica pura (testada).
export type SpotifyType = 'track' | 'album' | 'playlist' | 'artist' | 'episode' | 'show';
export interface SpotifyRef { type: SpotifyType; id: string }

const TYPES = 'track|album|playlist|artist|episode|show';
const WEB = new RegExp(`^https?://open\\.spotify\\.com/(?:intl-[a-z-]+/)?(?:embed/)?(${TYPES})/([A-Za-z0-9]{22})(?:[/?#].*)?$`, 'i');
const URI = new RegExp(`^spotify:(${TYPES}):([A-Za-z0-9]{22})$`, 'i');

/** Lê um link do Spotify (open.spotify.com ou spotify:tipo:id). Link curto (spotify.link) não dá pra ler. */
export function parseSpotify(input: string): SpotifyRef | null {
  const t = input.trim();
  const m = WEB.exec(t) ?? URI.exec(t);
  return m ? { type: m[1].toLowerCase() as SpotifyType, id: m[2] } : null;
}

export function embedUrl(r: SpotifyRef): string {
  return `https://open.spotify.com/embed/${r.type}/${r.id}?utm_source=generator&theme=0`;
}
export const webUrl = (r: SpotifyRef) => `https://open.spotify.com/${r.type}/${r.id}`;
export const appUrl = (r: SpotifyRef) => `spotify:${r.type}:${r.id}`;
/** Altura do player: faixa e episódio cabem no compacto; o resto mostra a lista. */
export const embedHeight = (r: SpotifyRef) => (r.type === 'track' || r.type === 'episode' ? 152 : 352);

export function linkProblem(input: string): string | null {
  const t = input.trim();
  if (!t) return 'Cole o link de uma música, playlist ou álbum.';
  if (/spotify\.link\//i.test(t)) return 'Esse é link curto. No Spotify, toque em Compartilhar → Copiar link da música (o que começa com open.spotify.com).';
  if (!parseSpotify(t)) return 'Não reconheci esse link. Copie pelo Spotify: Compartilhar → Copiar link.';
  return null;
}

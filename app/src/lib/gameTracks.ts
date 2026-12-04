// Pistas dos minijogos. São só o visual (cores e detalhes): a física e o ranking são os mesmos em todas,
// então o tempo/pontuação vale igual em qualquer pista. A escolha fica guardada só no aparelho. Puro (testável).
export type TrackId = 'autodromo' | 'neon' | 'deserto' | 'aeroporto' | 'chuva';

export interface TrackTheme {
  id: TrackId;
  name: string;
  sub: string;
  /** cor de amostra no seletor */
  swatch: string;
  accent: string;
  drag: { bg: string; panel: string; lane: string; edge: string; mark: string; finishDark: string };
  drift: { page: string; ground: string; ring: string; inner: string; cone: string; coneRing: string; coneCore: string; skid: string; deco: 'none' | 'neon' | 'sand' | 'lights' | 'rain' };
}

export const TRACKS: TrackTheme[] = [
  {
    id: 'autodromo', name: 'Autódromo', sub: 'Asfalto clássico', swatch: '#1D2027', accent: '#C6FF3D',
    drag: { bg: '#17191F', panel: '#0C0D10', lane: '#FFFFFF33', edge: '#FF7A1A', mark: '#FFFFFF', finishDark: '#14161A' },
    drift: { page: '#15171C', ground: '#1D2027', ring: '#C6FF3D', inner: '#FFFFFF', cone: '#FF7A1A', coneRing: '#FFD2A8', coneCore: '#FFB36B', skid: '#0A0B0E', deco: 'none' },
  },
  {
    id: 'neon', name: 'Rua neon', sub: 'Noite na cidade', swatch: '#FF3DCB', accent: '#FF3DCB',
    drag: { bg: '#120F1E', panel: '#0A0813', lane: '#B16BFF66', edge: '#FF3DCB', mark: '#7DF9FF', finishDark: '#120F1E' },
    drift: { page: '#0E0B18', ground: '#151024', ring: '#FF3DCB', inner: '#7DF9FF', cone: '#7DF9FF', coneRing: '#D6FDFF', coneCore: '#B6FBFF', skid: '#05030B', deco: 'neon' },
  },
  {
    id: 'deserto', name: 'Deserto', sub: 'Terra batida e areia', swatch: '#B8864B', accent: '#FFB347',
    drag: { bg: '#4A3826', panel: '#2A2016', lane: '#F5D9A733', edge: '#E8B76A', mark: '#F5D9A7', finishDark: '#3A2B1C' },
    drift: { page: '#2A2016', ground: '#5B4630', ring: '#FFB347', inner: '#F5D9A7', cone: '#FF5A1F', coneRing: '#FFD2A8', coneCore: '#FFB36B', skid: '#2A1D10', deco: 'sand' },
  },
  {
    id: 'aeroporto', name: 'Aeroporto', sub: 'Pista de pouso', swatch: '#8A93A3', accent: '#FFD84D',
    drag: { bg: '#2B2F36', panel: '#15181D', lane: '#FFD84D66', edge: '#FFD84D', mark: '#FFFFFF', finishDark: '#1C1F24' },
    drift: { page: '#1C1F24', ground: '#2F343C', ring: '#FFD84D', inner: '#FFFFFF', cone: '#FFD84D', coneRing: '#FFF1B0', coneCore: '#FFE680', skid: '#101215', deco: 'lights' },
  },
  {
    id: 'chuva', name: 'Chuva', sub: 'Pista molhada à noite', swatch: '#3C79A8', accent: '#5CC8FF',
    drag: { bg: '#141C28', panel: '#0A1018', lane: '#9ADCFF40', edge: '#5CC8FF', mark: '#CFEFFF', finishDark: '#101722' },
    drift: { page: '#0F1620', ground: '#18222F', ring: '#5CC8FF', inner: '#CFEFFF', cone: '#FF7A1A', coneRing: '#FFD2A8', coneCore: '#FFB36B', skid: '#05080D', deco: 'rain' },
  },
];

export const DEFAULT_TRACK: TrackId = 'autodromo';
export const trackById = (id: string | null | undefined): TrackTheme => TRACKS.find((t) => t.id === id) ?? TRACKS[0];

/** Pontos decorativos fixos (sem aleatório, pra não piscar a cada quadro): [x, y, tamanho] dentro de um raio. */
export function decoDots(kind: TrackTheme['drift']['deco'], radius: number): { x: number; y: number; r: number }[] {
  const n = kind === 'sand' ? 46 : kind === 'rain' ? 22 : kind === 'neon' ? 16 : kind === 'lights' ? 24 : 0;
  const out: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (kind === 'lights') { const a = (i / n) * Math.PI * 2; out.push({ x: Math.cos(a) * (radius - 2), y: Math.sin(a) * (radius - 2), r: 0.9 }); continue; }
    if (kind === 'neon') { const a = (i / n) * Math.PI * 2; out.push({ x: Math.cos(a) * radius * 0.82, y: Math.sin(a) * radius * 0.82, r: 0.7 }); continue; }
    const a = i * 2.399963; // ângulo áureo: espalha sem repetir
    const d = Math.sqrt((i + 0.5) / n) * radius * 0.94;
    out.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: kind === 'rain' ? 2.4 + (i % 4) : 0.5 + (i % 3) * 0.3 });
  }
  return out;
}

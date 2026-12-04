// Desenhos de pista dos minijogos. Cada desenho tem o SEU ranking: a chave do jogo no banco é `jogo` (padrão)
// ou `jogo:desenho`. O banco só aceita os desenhos listados aqui (mesma lista em db/migrations, migration 40).
export type BaseGame = 'arrancada' | 'drift';
export interface DragLayout { id: string; name: string; sub: string; len: number }

export const DRAG_LAYOUTS: DragLayout[] = [
  { id: 'padrao', name: '¼ de milha', sub: '402 m · clássica', len: 402 },
  { id: 'oitava', name: '⅛ de milha', sub: '201 m · tiro curto', len: 201 },
  { id: 'meia', name: '½ milha', sub: '804 m · maratona', len: 804 },
];
export const dragLayoutById = (id: string | null | undefined): DragLayout => DRAG_LAYOUTS.find((l) => l.id === id) ?? DRAG_LAYOUTS[0];

export const DB_LAYOUTS: Record<BaseGame, string[]> = {
  arrancada: ['oitava', 'meia'],
  drift: ['oito', 'slalom', 'rosca', 'trevo'],
};

export const gameKey = (game: BaseGame, layoutId: string | null | undefined): string =>
  !layoutId || layoutId === 'padrao' || !DB_LAYOUTS[game].includes(layoutId) ? game : `${game}:${layoutId}`;
export const baseGame = (key: string): BaseGame => (key.startsWith('drift') ? 'drift' : 'arrancada');
export const layoutOfKey = (key: string): string => key.split(':')[1] ?? 'padrao';

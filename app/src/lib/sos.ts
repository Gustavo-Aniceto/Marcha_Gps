// SOS: pedido de ajuda pras equipes (lógica pura, testada). Os textos batem com o banco (send_sos / sos_kind_text).

export type SosKind = 'batida' | 'quebrou' | 'ajuda';

export const SOS_KINDS: { kind: SosKind; label: string; text: string }[] = [
  { kind: 'batida', label: 'Bati o carro', text: 'Bateu o carro' },
  { kind: 'quebrou', label: 'O carro quebrou', text: 'O carro quebrou' },
  { kind: 'ajuda', label: 'Preciso de ajuda', text: 'Precisa de ajuda' },
];

export function sosKindText(k: string): string {
  return SOS_KINDS.find((x) => x.kind === k)?.text ?? 'Precisa de ajuda';
}

/** Enquanto o SOS está aberto, a posição vai de novo a cada minuto (se mexeu mais de 30 m). */
export const SOS_REFRESH_MS = 60_000;
export function shouldRefreshSos(last: { lat: number; lon: number; at: number } | null,
                                 now: { lat: number; lon: number }, nowMs: number, distM: number): boolean {
  if (!last) return true;
  return nowMs - last.at >= SOS_REFRESH_MS && distM >= 30;
}

/** "há 3 min" */
export function sosAge(createdAt: string, nowMs: number): string {
  const min = Math.max(0, Math.floor((nowMs - new Date(createdAt).getTime()) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return `há ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
}

/** Quem está indo: "@a está indo" / "@a e @b estão indo" / "@a e mais 2 estão indo". */
export function goingText(names: string[]): string | null {
  if (!names.length) return null;
  if (names.length === 1) return `@${names[0]} está indo`;
  if (names.length === 2) return `@${names[0]} e @${names[1]} estão indo`;
  return `@${names[0]} e mais ${names.length - 1} estão indo`;
}

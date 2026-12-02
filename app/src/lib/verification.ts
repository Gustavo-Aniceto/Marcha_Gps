// Verificação do membro (igual à regra do banco em try_verify): confirmações de quem já é verificado
// (2, ou 1 numa equipe com só o fundador) + check-in presencial (QR escaneado por fundador/admin/staff).

export interface VMember { user_id: string; status: string }
export interface Vouch { member_id: string; voucher_id: string }

export interface Progress {
  have: number; needed: number; checkedIn: boolean; iVouched: boolean;
  /** o que falta, em português, pra mostrar embaixo do nome */
  missing: string;
}

export function verificationProgress(memberId: string, me: string | undefined, members: VMember[],
                                     vouches: Vouch[], checkins: string[]): Progress {
  const verified = new Set(members.filter((m) => m.status === 'verified').map((m) => m.user_id));
  const needed = Math.max(1, Math.min(2, [...verified].filter((id) => id !== memberId).length));
  const mine = vouches.filter((v) => v.member_id === memberId);
  const have = Math.min(needed, new Set(mine.filter((v) => verified.has(v.voucher_id)).map((v) => v.voucher_id)).size);
  const checkedIn = checkins.includes(memberId);
  const iVouched = !!me && mine.some((v) => v.voucher_id === me);
  const parts: string[] = [];
  if (have < needed) parts.push(needed - have === 1 ? 'falta 1 confirmação' : `faltam ${needed - have} confirmações`);
  if (!checkedIn) parts.push('falta o check-in no encontro (QR)');
  return { have, needed, checkedIn, iVouched, missing: parts.length ? cap(parts.join(' e ')) : 'Pronto pra virar verificado' };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Textos e formato do código de convite (lógica pura, testada).

/**
 * Formata enquanto digita: maiúsculo, com hífen no meio (XXXX-XXXX).
 * Os códigos só usam 0-9 e A-F: O vira 0, I e L viram 1 (confusão comum) e o resto nem entra.
 */
export function formatInviteCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-F]/g, '').slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function inviteStatusText(status: string): string {
  switch (status) {
    case 'usado': return 'Esse convite já foi usado. Peça um novo pra quem te convidou.';
    case 'vencido': return 'Esse convite venceu (vale 7 dias). Peça um novo pra quem te convidou.';
    default: return 'Convite não encontrado. Confira o código.';
  }
}

/** Quem tenta entrar sem código de convite. */
export const NO_INVITE = {
  title: 'Infelizmente a entrada é só com convite',
  text: 'Não foi dessa vez, mas busque um membro do Marcha GPS e peça o seu convite. '
    + 'Ele te manda um link: é só tocar que o código já vem preenchido.',
};

/** true = ainda não tem um código completo (XXXX-XXXX) pra conferir. */
export function missingInvite(code: string): boolean {
  return formatInviteCode(code).length !== 9;
}

// Atualização automática do site instalável (lógica pura, testada).
// A cada deploy o build grava /version.json com o commit. O app confere de tempos em tempos; achou versão nova,
// recarrega sozinho num momento seguro. A rota volta como estava (o endereço é o mesmo) e a navegação em andamento
// já é guardada no aparelho (marcha.navegacao.ativa).

/** Lê o version.json; devolve o commit (12 primeiros caracteres) ou null se vier torto. */
export function parseVersion(raw: unknown): string | null {
  const v = (raw as { v?: unknown } | null)?.v;
  return typeof v === 'string' && /^[0-9a-zA-Z._-]{3,64}$/.test(v) ? v.slice(0, 12) : null;
}

/** Tem versão nova? ('dev' = rodando local, nunca atualiza.) */
export function isNewer(running: string, latest: string | null): boolean {
  return !!latest && running !== 'dev' && latest !== running;
}

export interface Moment {
  hidden: boolean;       // aba/app em segundo plano
  idleMs: number;        // há quanto tempo a pessoa não toca na tela
  typing: boolean;       // tem campo de texto em foco (não perder o que está escrevendo)
  game: boolean;         // está numa partida de minijogo
  navigating: boolean;   // guiando uma rota agora
}

/** Quando é seguro recarregar. Em segundo plano sempre (a pessoa nem vê); aberto, só parado e sem risco. */
export function safeToReload(m: Moment): boolean {
  if (m.hidden) return true;
  if (m.typing || m.game || m.navigating) return false;
  return m.idleMs >= 20000;
}

/** Depois de recarregar pra atualizar, não tenta de novo a mesma versão por 10 min (evita laço se algo ficou em cache). */
export function canTry(lastTry: { v: string; at: number } | null, latest: string, now: number): boolean {
  return !(lastTry && lastTry.v === latest && now - lastTry.at < 10 * 60 * 1000);
}

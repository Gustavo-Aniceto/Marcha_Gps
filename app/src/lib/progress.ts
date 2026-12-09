// Progresso real de envio (0 a 100). Puro e testado.
export function uploadPercent(loaded: number, total: number): number {
  if (!Number.isFinite(loaded) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((loaded / total) * 100)));
}

/** Etapa X de Y (ex.: exportar dados). */
export function stepLabel(done: number, total: number): string {
  const t = Math.max(1, Math.floor(total));
  const d = Math.max(0, Math.min(t, Math.floor(done)));
  return `etapa ${Math.min(t, d + 1)} de ${t}`;
}

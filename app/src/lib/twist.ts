// Girar o mapa com dois dedos. O do MapLibre só começa depois de uma torção grande (25 px na volta dos dedos)
// e some quando a pessoa também aproxima os dedos; aqui começa com uns graus de torção, acompanha sem pular
// e aguenta a volta de 180° pra -180° do ângulo.

/** Leva qualquer diferença de ângulo pro intervalo -180..180. */
export function norm180(d: number): number { return ((d % 360) + 540) % 360 - 180; }

export interface Twist { total: number; last: number; on: boolean; base: number; threshold: number }

export function twistStart(angle: number, threshold = 6): Twist {
  return { total: 0, last: angle, on: false, base: 0, threshold };
}

/** Passa o ângulo atual da reta entre os dois dedos. Devolve quantos graus girou desde que começou
 *  (positivo = sentido horário), ou null enquanto ainda está abaixo do limite. A 1ª devolução é 0 (sem pulo). */
export function twistMove(t: Twist, angle: number): number | null {
  t.total += norm180(angle - t.last);
  t.last = angle;
  if (!t.on) {
    if (Math.abs(t.total) < t.threshold) return null;
    t.on = true; t.base = t.total;
  }
  return t.total - t.base;
}

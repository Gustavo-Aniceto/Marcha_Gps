// Limite simples por pessoa (na memória do Worker). Não é perfeito entre servidores,
// mas segura abuso e mantém o uso justo dos servidores públicos de mapa.
export class RateLimiter {
  private hits = new Map<string, number[]>();
  private max: number;
  private windowMs: number;
  constructor(max: number, windowMs: number) { this.max = max; this.windowMs = windowMs; }

  allow(key: string, now = Date.now()): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) { this.hits.set(key, list); return false; }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) this.hits.clear(); // não deixa a memória crescer
    return true;
  }
}

/** Bloqueio temporário de quem erra demais (ex.: chutar código do e-mail). */
export class FailureGate {
  private fails = new Map<string, { n: number; first: number; until: number }>();
  private max: number;
  private windowMs: number;
  private blockMs: number;
  constructor(max: number, windowMs: number, blockMs: number) { this.max = max; this.windowMs = windowMs; this.blockMs = blockMs; }

  /** Segundos que ainda faltam de bloqueio (0 = liberado). */
  blockedFor(key: string, now = Date.now()): number {
    const f = this.fails.get(key);
    return f && f.until > now ? Math.ceil((f.until - now) / 1000) : 0;
  }

  fail(key: string, now = Date.now()): void {
    let f = this.fails.get(key);
    if (!f || now - f.first > this.windowMs) f = { n: 0, first: now, until: 0 };
    f.n += 1;
    if (f.n >= this.max) { f.until = now + this.blockMs; f.n = 0; f.first = now; }
    this.fails.set(key, f);
    if (this.fails.size > 5000) this.fails.clear();
  }

  reset(key: string): void { this.fails.delete(key); }
}

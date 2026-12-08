// Conexão com o adaptador OBD. No app nativo ainda não existe (fica pra uma próxima etapa): só o site (Chrome no Android) liga.
import type { Send } from './obd.ts';

export interface ObdLink { name: string; send: Send; close: () => void; onClose?: (f: () => void) => void }

export function obdSupported(): boolean { return false; }
export function obdUnsupportedReason(): string {
  return 'A conexão com o adaptador OBD funciona pelo site instalado no Chrome do Android. No app nativo ela chega em breve.';
}
export async function connectObd(): Promise<ObdLink> { throw new Error('obd_nao_suportado'); }

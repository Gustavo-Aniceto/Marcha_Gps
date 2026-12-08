// Web Bluetooth: fala com adaptadores ELM327 BLE (Chrome no Android). Adaptador Bluetooth "clássico" e iPhone/Safari não funcionam aqui.
import type { Send } from './obd.ts';

export interface ObdLink { name: string; send: Send; close: () => void; onClose?: (f: () => void) => void }

// serviços de UART mais comuns nos ELM327 BLE (Veepeak, vLinker, Vgate, OBDLink CX, genéricos)
const SERVICES: (number | string)[] = [0xfff0, 0xffe0, 0x18f0, 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '6e400001-b5a3-f393-e0a9-e50e24dcca9e', '0000ae00-0000-1000-8000-00805f9b34fb'];

type Nav = Navigator & { bluetooth?: { requestDevice: (o: unknown) => Promise<BtDevice> } };
interface Chr {
  properties: { notify: boolean; write: boolean; writeWithoutResponse: boolean };
  startNotifications: () => Promise<Chr>;
  addEventListener: (t: string, f: (e: { target: { value: DataView } }) => void) => void;
  writeValueWithResponse?: (v: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (v: BufferSource) => Promise<void>;
  writeValue: (v: BufferSource) => Promise<void>;
}
interface Svc { uuid: string; getCharacteristics: () => Promise<Chr[]> }
interface BtDevice { name?: string; addEventListener?: (t: string, f: () => void) => void; gatt?: { connect: () => Promise<{ getPrimaryServices: () => Promise<Svc[]>; connected: boolean; disconnect: () => void }> }; }

export function obdSupported(): boolean {
  return typeof navigator !== 'undefined' && !!(navigator as Nav).bluetooth && typeof window !== 'undefined' && window.isSecureContext;
}
export function obdUnsupportedReason(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone|iPad|iPod/.test(ua)) return 'O iPhone não deixa o site falar com o adaptador Bluetooth. Use um celular Android com o Chrome (a versão para iPhone fica para o app nativo).';
  return 'Este navegador não liga no Bluetooth. Abra o Marcha GPS no Chrome do Android.';
}

export async function connectObd(): Promise<ObdLink> {
  const bt = (navigator as Nav).bluetooth;
  if (!bt) throw new Error('obd_nao_suportado');
  const dev = await bt.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
  const server = await dev.gatt!.connect();
  let rx: Chr | null = null; let tx: Chr | null = null;
  // prefere os serviços de UART conhecidos (outros, como Bateria, também têm "notify" e não servem)
  const uuidOf = (x: number | string) => (typeof x === 'number' ? `0000${x.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb` : x);
  const rank = (u: string) => { const i = SERVICES.findIndex((x) => uuidOf(x) === u.toLowerCase()); return i < 0 ? 99 : i; };
  const services = (await server.getPrimaryServices()).sort((a, b) => rank(a.uuid) - rank(b.uuid));
  for (const svc of services) {
    if (rank(svc.uuid) === 99) continue;
    for (const ch of await svc.getCharacteristics()) {
      if (!rx && ch.properties.notify) rx = ch;
      if (!tx && (ch.properties.write || ch.properties.writeWithoutResponse)) tx = ch;
    }
    if (rx && tx) break;
  }
  if (!rx || !tx) { server.disconnect(); throw new Error('obd_sem_uart'); }
  const dec = new TextDecoder();
  let buf = '';
  let waiter: ((s: string) => void) | null = null;
  await rx.startNotifications();
  rx.addEventListener('characteristicvaluechanged', (e) => {
    buf += dec.decode(e.target.value);
    if (buf.includes('>') && waiter) { const w = waiter; waiter = null; const out = buf; buf = ''; w(out); }
  });
  const enc = new TextEncoder();
  let queue: Promise<unknown> = Promise.resolve();
  const sendOne = (cmd: string): Promise<string> => new Promise((resolve, reject) => {
    buf = '';
    const t = setTimeout(() => { waiter = null; reject(new Error('obd_sem_resposta')); }, cmd === 'ATZ' ? 6000 : 9000);
    waiter = (s) => { clearTimeout(t); resolve(s); };
    const data = enc.encode(cmd + '\r');
    const w = tx!.properties.writeWithoutResponse && tx!.writeValueWithoutResponse ? tx!.writeValueWithoutResponse(data) : tx!.writeValue(data);
    w.catch((err) => { clearTimeout(t); waiter = null; reject(err); });
  });
  // um comando por vez (o adaptador só entende um)
  const send: Send = (cmd) => { const p = queue.then(() => sendOne(cmd), () => sendOne(cmd)); queue = p.catch(() => undefined); return p; };
  let closed: (() => void) | null = null;
  dev.addEventListener?.('gattserverdisconnected', () => { closed?.(); });
  return { name: dev.name || 'Adaptador OBD', send, onClose: (f) => { closed = f; }, close: () => { try { server.disconnect(); } catch { /* já caiu */ } } };
}

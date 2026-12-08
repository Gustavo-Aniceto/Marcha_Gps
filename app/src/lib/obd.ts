// Diagnóstico OBD-II (adaptador ELM327): conversa, decodificação e textos. Tudo puro (sem Bluetooth, sem tela) pra testar.
// O que sai daqui NUNCA inclui velocidade: ela nem é lida (regra da casa: nada de premiar/guardar velocidade).

export type Send = (cmd: string) => Promise<string>;

export const ELM_INIT = ['ATZ', 'ATE0', 'ATL0', 'ATS0', 'ATH0', 'ATSP0'];

const ERRORS = ['NO DATA', 'UNABLE TO CONNECT', 'CAN ERROR', 'BUS INIT', 'BUS ERROR', 'BUFFER FULL', 'STOPPED', 'ERROR', 'FB ERROR', 'DATA ERROR'];

/** Resposta crua do adaptador → bytes (0-255). Aceita multi-quadro ("008", "0: ...", "1: ...") e lixo ("SEARCHING..."). */
export function replyBytes(raw: string): number[] | null {
  const up = raw.toUpperCase().replace(/>/g, '');
  if (ERRORS.some((e) => up.includes(e)) || up.trim() === '?') return null;
  let lines = up.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => l && !l.includes('SEARCHING') && !/^ATZ|^ELM|^OK$/.test(l));
  if (lines.length > 1 && /^[0-9A-F]{3}$/.test(lines[0])) lines = lines.slice(1);   // total de bytes do multi-quadro
  const out: number[] = [];
  for (const l of lines) {
    const body = l.replace(/^[0-9A-F]:/, '').replace(/[^0-9A-F]/g, '');
    if (body.length % 2) return null;
    for (let i = 0; i < body.length; i += 2) out.push(parseInt(body.slice(i, i + 2), 16));
  }
  return out.length ? out : null;
}

/** Dados depois do cabeçalho da resposta (0x40+modo, [pid]). Procura o cabeçalho (pode haver ruído antes). */
export function payload(bytes: number[] | null, mode: number, pid?: number): number[] | null {
  if (!bytes) return null;
  const head = 0x40 + mode;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== head) continue;
    if (pid == null) return bytes.slice(i + 1);
    if (bytes[i + 1] === pid) return bytes.slice(i + 2);
  }
  return null;
}

export interface Live {
  coolantC?: number; rpm?: number; loadPct?: number; throttlePct?: number; intakeC?: number; oilC?: number;
  fuelLevelPct?: number; batteryV?: number; stft?: number; ltft?: number; mapKpa?: number; mafGs?: number;
}

type Dec = (b: number[]) => number | undefined;
const A = (b: number[]) => b[0];
const AB = (b: number[]) => b[0] * 256 + b[1];
export const PIDS: { pid: number; key: keyof Live; len: number; dec: Dec; label: string; unit: string }[] = [
  { pid: 0x05, key: 'coolantC', len: 1, dec: (b) => A(b) - 40, label: 'Temperatura da água', unit: '°C' },
  { pid: 0x0c, key: 'rpm', len: 2, dec: (b) => Math.round(AB(b) / 4), label: 'Rotação', unit: 'rpm' },
  { pid: 0x04, key: 'loadPct', len: 1, dec: (b) => Math.round((A(b) * 100) / 255), label: 'Carga do motor', unit: '%' },
  { pid: 0x11, key: 'throttlePct', len: 1, dec: (b) => Math.round((A(b) * 100) / 255), label: 'Borboleta', unit: '%' },
  { pid: 0x0f, key: 'intakeC', len: 1, dec: (b) => A(b) - 40, label: 'Ar de admissão', unit: '°C' },
  { pid: 0x5c, key: 'oilC', len: 1, dec: (b) => A(b) - 40, label: 'Temperatura do óleo', unit: '°C' },
  { pid: 0x2f, key: 'fuelLevelPct', len: 1, dec: (b) => Math.round((A(b) * 100) / 255), label: 'Nível de combustível', unit: '%' },
  { pid: 0x42, key: 'batteryV', len: 2, dec: (b) => Math.round(AB(b) / 100) / 10, label: 'Tensão da bateria', unit: 'V' },
  { pid: 0x06, key: 'stft', len: 1, dec: (b) => Math.round(((A(b) - 128) * 1000) / 128) / 10, label: 'Correção curta (combustível)', unit: '%' },
  { pid: 0x07, key: 'ltft', len: 1, dec: (b) => Math.round(((A(b) - 128) * 1000) / 128) / 10, label: 'Correção longa (combustível)', unit: '%' },
  { pid: 0x0b, key: 'mapKpa', len: 1, dec: (b) => A(b), label: 'Pressão do coletor', unit: 'kPa' },
  { pid: 0x10, key: 'mafGs', len: 2, dec: (b) => Math.round(AB(b)) / 100, label: 'Fluxo de ar (MAF)', unit: 'g/s' },
];

export function decodePid(pid: number, data: number[] | null): number | undefined {
  const d = PIDS.find((p) => p.pid === pid);
  if (!d || !data || data.length < d.len) return undefined;
  return d.dec(data);
}

/** PID 01 01: luz da injeção (MIL) e quantos códigos guardados. */
export function decodeStatus(data: number[] | null): { mil: boolean; count: number } | null {
  if (!data || data.length < 1) return null;
  return { mil: (data[0] & 0x80) !== 0, count: data[0] & 0x7f };
}

/** Dois bytes → código (P0133, C0035, B1000, U0100). 0000 = sem código. */
export function dtcCode(hi: number, lo: number): string | null {
  if (hi === 0 && lo === 0) return null;
  const sys = 'PCBU'[(hi >> 6) & 3];
  const d1 = (hi >> 4) & 3;
  const hex = (n: number) => n.toString(16).toUpperCase();
  return `${sys}${d1}${hex(hi & 15)}${hex(lo >> 4)}${hex(lo & 15)}`;
}

/** Bytes depois do 43/47/4A → lista de códigos. Em CAN pode vir um byte com a quantidade na frente: usa a quantidade esperada pra decidir. */
export function decodeDtcs(data: number[] | null, expected?: number): string[] {
  if (!data || !data.length) return [];
  let b = data;
  const skipCount = expected != null && expected > 0 ? b[0] === expected && b.length - 1 >= expected * 2 : b.length % 2 === 1;
  if (skipCount) b = b.slice(1);
  const out: string[] = [];
  for (let i = 0; i + 1 < b.length; i += 2) {
    const c = dtcCode(b[i], b[i + 1]);
    if (c && !out.includes(c)) out.push(c);
  }
  return expected != null && expected > 0 ? out.slice(0, Math.max(expected, out.length)) : out;
}

/** Modo 09 PID 02: o VIN (17 letras/números, sem I, O, Q). */
export function decodeVin(data: number[] | null): string | null {
  if (!data) return null;
  const s = data.filter((n) => n >= 0x30 && n <= 0x5a).map((n) => String.fromCharCode(n)).join('');
  const m = s.match(/[A-HJ-NPR-Z0-9]{17}/);
  return m ? m[0] : null;
}

export interface Readiness { name: string; ready: boolean }
export interface Snapshot {
  mil: boolean | null;
  count: number | null;
  stored: string[];
  pending: string[];
  vin: string | null;
  live: Live;
  supported: number[];
  readiness: Readiness[];      // monitores de emissão (o que a inspeção veicular olha)
  freeze: { code: string | null; live: Live } | null;   // situação do carro quando a falha aconteceu
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** Máscara de 4 bytes (PIDs 01-20, 21-40...) → lista de PIDs que o carro responde. */
export function decodeSupported(base: number, data: number[] | null): number[] {
  if (!data || data.length < 4) return [];
  const out: number[] = [];
  for (let i = 0; i < 32; i++) if ((data[i >> 3] >> (7 - (i & 7))) & 1) out.push(base + i + 1);
  return out;
}

export async function readSupported(send: Send): Promise<number[]> {
  const all: number[] = [];
  for (let base = 0; base <= 0x60; base += 0x20) {
    let d: number[] | null = null;
    try { d = payload(replyBytes(await send('01' + hex2(base))), 1, base); } catch { break; }
    if (!d || d.length < 4) break;
    const got = decodeSupported(base, d);
    all.push(...got);
    if (!got.includes(base + 0x20)) break;
  }
  return all;
}

const MONITORS: [number, string][] = [[0, 'Catalisador'], [1, 'Catalisador aquecido'], [2, 'Vapores do tanque (EVAP)'], [3, 'Ar secundário'],
                                       [4, 'Ar-condicionado'], [5, 'Sonda lambda'], [6, 'Aquecimento da sonda'], [7, 'Recirculação (EGR)']];

/** PID 01 01 (bytes A-D) → monitores do motor a gasolina/etanol/flex e se já completaram. */
export function decodeReadiness(d: number[] | null): Readiness[] {
  if (!d || d.length < 4 || (d[1] & 0x08)) return [];   // bit 3 = diesel: outra tabela, não mostramos
  const out: Readiness[] = [];
  const cont: [number, string][] = [[0, 'Falhas de ignição'], [1, 'Sistema de combustível'], [2, 'Componentes']];
  for (const [bit, name] of cont) if ((d[1] >> bit) & 1) out.push({ name, ready: !((d[1] >> (bit + 4)) & 1) });
  for (const [bit, name] of MONITORS) if ((d[2] >> bit) & 1) out.push({ name, ready: !((d[3] >> bit) & 1) });
  return out;
}

/** Prepara o adaptador. Falha se o carro não responder. */
export async function initAdapter(send: Send): Promise<void> {
  for (const c of ELM_INIT) { try { await send(c); } catch { if (c === 'ATZ') continue; throw new Error('obd_sem_resposta'); } }
  const probe = replyBytes(await send('0100'));
  if (!probe || !payload(probe, 1, 0)) throw new Error('obd_carro_sem_resposta');
}

/** Lê códigos guardados, pendentes, luz da injeção, VIN, prontidão, quadro congelado e os dados ao vivo que o carro oferece. */
export async function readSnapshot(send: Send): Promise<Snapshot> {
  const status = payload(replyBytes(await send('0101')), 1, 1);
  const st = decodeStatus(status);
  const stored = decodeDtcs(payload(replyBytes(await send('03')), 3), st?.count);
  const pending = decodeDtcs(payload(replyBytes(await send('07')), 7)).filter((c) => !stored.includes(c));
  let vin: string | null = null;
  try { vin = decodeVin(payload(replyBytes(await send('0902')), 9, 2)); } catch { /* alguns carros não têm */ }
  const supported = await readSupported(send).catch(() => [] as number[]);
  const live = await readLive(send, supported);
  const freeze = stored.length || pending.length ? await readFreeze(send).catch(() => null) : null;
  return { mil: st ? st.mil : null, count: st ? st.count : null, stored, pending, vin, live, supported, readiness: decodeReadiness(status), freeze };
}

/** Dados ao vivo. Com a lista de PIDs que o carro aceita, pergunta só esses (bem mais rápido). */
export async function readLive(send: Send, supported?: number[]): Promise<Live> {
  const live: Live = {};
  const list = supported && supported.length ? PIDS.filter((p) => supported.includes(p.pid)) : PIDS;
  for (const p of list) {
    try {
      const v = decodePid(p.pid, payload(replyBytes(await send('01' + hex2(p.pid))), 1, p.pid));
      if (v != null && Number.isFinite(v)) (live as Record<string, number>)[p.key] = v;
    } catch { /* PID que o carro não tem: segue */ }
  }
  return live;
}

const FREEZE_PIDS = [0x05, 0x0c, 0x04, 0x06, 0x07, 0x0b, 0x0f];   // de propósito sem velocidade

/** Modo 02: o código que gravou o quadro e como o motor estava na hora. */
export async function readFreeze(send: Send): Promise<{ code: string | null; live: Live } | null> {
  const d = payload(replyBytes(await send('020200')), 2, 2);
  if (!d) return null;
  const code = d.length >= 3 ? dtcCode(d[1], d[2]) : null;
  if (!code) return null;
  const live: Live = {};
  for (const pid of FREEZE_PIDS) {
    try {
      const p = PIDS.find((x) => x.pid === pid)!;
      const r = payload(replyBytes(await send('02' + hex2(pid) + '00')), 2, pid);
      const v = decodePid(pid, r ? r.slice(1) : null);   // 1º byte = número do quadro
      if (v != null && Number.isFinite(v)) (live as Record<string, number>)[p.key] = v;
    } catch { /* segue */ }
  }
  return { code, live };
}

/** Texto pra copiar e mandar pro mecânico. */
export function reportText(car: string, s: Snapshot, whenText: string, km?: number | null): string {
  const L: string[] = [`Diagnóstico OBD — ${car}`, `Data: ${whenText}${km != null ? ` · ${km} km` : ''}`];
  if (s.vin) L.push(`Chassi (VIN): ${s.vin}`);
  L.push(s.mil == null ? 'Luz da injeção: sem informação' : s.mil ? 'Luz da injeção: acesa' : 'Luz da injeção: apagada');
  if (!s.stored.length && !s.pending.length) L.push('Nenhum código de falha.');
  for (const c of s.stored) L.push(`• ${c} — ${describeDtc(c).title}`);
  for (const c of s.pending) L.push(`• ${c} (pendente) — ${describeDtc(c).title}`);
  const live = PIDS.filter((p) => s.live[p.key] != null).map((p) => `${p.label}: ${String(s.live[p.key]).replace('.', ',')} ${p.unit}`);
  if (live.length) L.push('', 'Dados na leitura:', ...live);
  const nr = s.readiness.filter((r) => !r.ready).map((r) => r.name);
  if (s.readiness.length) L.push('', nr.length ? `Monitores ainda incompletos: ${nr.join(', ')}` : 'Todos os monitores de emissão completos.');
  L.push('', 'Gerado pelo Marcha GPS. Guia geral, não substitui o diagnóstico de um mecânico.');
  return L.join('\n');
}

/** Apaga os códigos e apaga a luz (modo 04). Confere se o carro confirmou. */
export async function clearCodes(send: Send): Promise<boolean> {
  const r = replyBytes(await send('04'));
  return !!r && r.includes(0x44);
}

// ───────────────────────── textos em português ─────────────────────────
export type Gravidade = 'info' | 'atencao' | 'urgente';
export interface DtcInfo { code: string; title: string; hint: string; level: Gravidade }

const KNOWN: Record<string, [string, string, Gravidade]> = {
  P0016: ['Sincronismo do comando x virabrequim', 'Pode ser correia/corrente esticada ou sensor. Evite rodar muito até verificar.', 'urgente'],
  P0087: ['Pressão do combustível baixa', 'Filtro, bomba ou regulador. Pode deixar o carro sem força.', 'atencao'],
  P0101: ['Sensor de fluxo de ar (MAF) fora da faixa', 'Sujeira no sensor, filtro de ar ou entrada de ar falsa.', 'atencao'],
  P0102: ['Sensor de fluxo de ar (MAF) com sinal baixo', 'Sensor sujo, conector solto ou fio com problema.', 'atencao'],
  P0105: ['Sensor de pressão do coletor (MAP) com defeito', 'Sensor, mangueira de vácuo ou conector.', 'atencao'],
  P0110: ['Sensor de temperatura do ar com defeito', 'Sensor ou conector. Costuma deixar a injeção desregulada.', 'atencao'],
  P0115: ['Sensor de temperatura da água com defeito', 'Sensor ou conector. Pode ligar a ventoinha sem necessidade ou dificultar a partida.', 'atencao'],
  P0116: ['Temperatura da água fora do esperado', 'Termostato preso aberto ou sensor. Acompanhe o ponteiro de temperatura.', 'atencao'],
  P0117: ['Temperatura da água: sinal baixo', 'Sensor ou fiação em curto.', 'atencao'],
  P0118: ['Temperatura da água: sinal alto', 'Sensor ou fiação aberta.', 'atencao'],
  P0120: ['Sensor da borboleta/pedal com defeito', 'Corpo de borboleta sujo, sensor ou conector.', 'atencao'],
  P0122: ['Sensor da borboleta: sinal baixo', 'Sensor, fiação ou corpo de borboleta.', 'atencao'],
  P0128: ['Motor demora a esquentar', 'Termostato preso aberto é o mais comum.', 'info'],
  P0130: ['Sonda lambda (antes do catalisador) com defeito', 'Sonda, fiação ou vazamento no escape.', 'atencao'],
  P0131: ['Sonda lambda 1: tensão baixa', 'Sonda velha, mistura pobre ou vazamento no escape.', 'atencao'],
  P0133: ['Sonda lambda 1 lenta', 'Sonda envelhecida. Gasta mais combustível se ficar assim.', 'atencao'],
  P0135: ['Aquecimento da sonda lambda 1', 'Resistência da sonda ou fusível/fiação.', 'atencao'],
  P0171: ['Mistura pobre (banco 1)', 'Entrada de ar falsa, MAF sujo, bomba/bico fraco. Não ignore por muito tempo.', 'atencao'],
  P0172: ['Mistura rica (banco 1)', 'Bico vazando, sensor, filtro de ar entupido. Gasta mais e pode danificar o catalisador.', 'atencao'],
  P0174: ['Mistura pobre (banco 2)', 'Mesmas causas do P0171, no outro banco de cilindros.', 'atencao'],
  P0175: ['Mistura rica (banco 2)', 'Mesmas causas do P0172, no outro banco de cilindros.', 'atencao'],
  P0201: ['Bico injetor do cilindro 1', 'Bico, conector ou fiação.', 'atencao'],
  P0202: ['Bico injetor do cilindro 2', 'Bico, conector ou fiação.', 'atencao'],
  P0203: ['Bico injetor do cilindro 3', 'Bico, conector ou fiação.', 'atencao'],
  P0204: ['Bico injetor do cilindro 4', 'Bico, conector ou fiação.', 'atencao'],
  P0217: ['Superaquecimento do motor', 'Pare em local seguro e deixe esfriar. Veja água, ventoinha e vazamentos antes de seguir.', 'urgente'],
  P0230: ['Circuito da bomba de combustível', 'Relé, fusível, fiação ou a própria bomba.', 'atencao'],
  P0261: ['Bico injetor do cilindro 1: sinal baixo', 'Fiação ou bico.', 'atencao'],
  P0300: ['Falhas de ignição em vários cilindros', 'Velas, cabos, bobinas ou combustível. Com a luz piscando, evite rodar: pode estragar o catalisador.', 'urgente'],
  P0301: ['Falha de ignição no cilindro 1', 'Vela, bobina/cabo ou bico desse cilindro.', 'atencao'],
  P0302: ['Falha de ignição no cilindro 2', 'Vela, bobina/cabo ou bico desse cilindro.', 'atencao'],
  P0303: ['Falha de ignição no cilindro 3', 'Vela, bobina/cabo ou bico desse cilindro.', 'atencao'],
  P0304: ['Falha de ignição no cilindro 4', 'Vela, bobina/cabo ou bico desse cilindro.', 'atencao'],
  P0325: ['Sensor de detonação (knock)', 'Sensor, conector ou fiação.', 'atencao'],
  P0335: ['Sensor de rotação (virabrequim)', 'Sensor ou fiação. Pode apagar o motor ou impedir a partida.', 'urgente'],
  P0340: ['Sensor de fase (comando)', 'Sensor ou fiação. Partida difícil é comum.', 'atencao'],
  P0351: ['Bobina de ignição 1', 'Bobina ou conector.', 'atencao'],
  P0352: ['Bobina de ignição 2', 'Bobina ou conector.', 'atencao'],
  P0353: ['Bobina de ignição 3', 'Bobina ou conector.', 'atencao'],
  P0354: ['Bobina de ignição 4', 'Bobina ou conector.', 'atencao'],
  P0401: ['Fluxo do EGR insuficiente', 'Válvula EGR ou passagens entupidas.', 'atencao'],
  P0420: ['Catalisador com eficiência baixa (banco 1)', 'Catalisador velho, sonda ou vazamento no escape. Pode ser caro: confirme antes de trocar.', 'atencao'],
  P0430: ['Catalisador com eficiência baixa (banco 2)', 'Mesmas causas do P0420, no outro banco.', 'atencao'],
  P0440: ['Sistema de vapores de combustível (EVAP)', 'Tampa do tanque mal fechada é a causa mais comum. Aperte e veja se apaga.', 'info'],
  P0441: ['EVAP: fluxo de purga incorreto', 'Válvula de purga ou mangueiras.', 'info'],
  P0442: ['EVAP: vazamento pequeno', 'Tampa do tanque, mangueiras ou válvulas.', 'info'],
  P0455: ['EVAP: vazamento grande', 'Tampa do tanque aberta ou mangueira solta.', 'info'],
  P0500: ['Sensor de velocidade do veículo', 'Sensor, fiação ou painel. Pode afetar câmbio e velocímetro.', 'atencao'],
  P0505: ['Controle da marcha lenta', 'Corpo de borboleta sujo ou válvula de marcha lenta.', 'atencao'],
  P0506: ['Marcha lenta mais baixa que o esperado', 'Corpo de borboleta sujo ou entrada de ar falsa.', 'info'],
  P0507: ['Marcha lenta mais alta que o esperado', 'Entrada de ar falsa ou corpo de borboleta.', 'info'],
  P0562: ['Tensão do sistema baixa', 'Bateria fraca ou alternador. Meça a bateria.', 'atencao'],
  P0563: ['Tensão do sistema alta', 'Regulador do alternador. Pode danificar a bateria.', 'atencao'],
  P0600: ['Comunicação interna da central', 'Procure um eletricista/injeção.', 'atencao'],
  P0605: ['Memória da central (ECU)', 'Procure um especialista em injeção.', 'atencao'],
  P0700: ['Câmbio automático: defeito registrado', 'Leia também os códigos do câmbio com scanner completo.', 'atencao'],
  P0715: ['Sensor de velocidade da turbina (câmbio)', 'Sensor ou fiação.', 'atencao'],
  P0730: ['Relação de marcha incorreta', 'Óleo do câmbio, solenoides ou desgaste. Procure um especialista.', 'urgente'],
  P0011: ['Comando de válvulas adiantado (variador)', 'Óleo sujo/baixo, válvula do variador ou sensor. Confira o nível e a validade do óleo.', 'atencao'],
  P0012: ['Comando de válvulas atrasado (variador)', 'Óleo sujo/baixo, válvula do variador ou sensor.', 'atencao'],
  P0030: ['Aquecimento da sonda lambda 1', 'Resistência da sonda, fusível ou fiação.', 'atencao'],
  P0107: ['Sensor de pressão do coletor (MAP): sinal baixo', 'Sensor, mangueira de vácuo ou fiação.', 'atencao'],
  P0108: ['Sensor de pressão do coletor (MAP): sinal alto', 'Sensor ou fiação.', 'atencao'],
  P0112: ['Temperatura do ar: sinal baixo', 'Sensor ou fiação em curto.', 'atencao'],
  P0113: ['Temperatura do ar: sinal alto', 'Sensor ou fiação aberta.', 'atencao'],
  P0121: ['Sensor da borboleta/pedal fora da faixa', 'Corpo de borboleta sujo ou sensor.', 'atencao'],
  P0125: ['Motor demora a chegar na temperatura certa', 'Termostato ou sensor de temperatura.', 'info'],
  P0132: ['Sonda lambda 1: tensão alta', 'Mistura rica, sonda ou fiação.', 'atencao'],
  P0134: ['Sonda lambda 1 sem sinal', 'Sonda, conector ou vazamento no escape.', 'atencao'],
  P0136: ['Sonda lambda 2 (depois do catalisador)', 'Sonda, fiação ou vazamento no escape.', 'atencao'],
  P0137: ['Sonda lambda 2: tensão baixa', 'Sonda velha ou fiação.', 'atencao'],
  P0138: ['Sonda lambda 2: tensão alta', 'Sonda ou fiação.', 'atencao'],
  P0141: ['Aquecimento da sonda lambda 2', 'Resistência da sonda, fusível ou fiação.', 'atencao'],
  P0170: ['Correção de combustível fora do limite (banco 1)', 'Entrada de ar falsa, sonda, bico ou pressão do combustível.', 'atencao'],
  P0200: ['Circuito dos bicos injetores', 'Fiação, relé ou central.', 'atencao'],
  P0222: ['Sensor da borboleta B: sinal baixo', 'Sensor ou fiação.', 'atencao'],
  P0234: ['Turbo com pressão acima do limite', 'Válvula wastegate, mangueiras ou controle. Evite acelerar forte.', 'urgente'],
  P0243: ['Válvula wastegate do turbo', 'Válvula, vácuo ou fiação.', 'atencao'],
  P0299: ['Turbo com pressão abaixo do esperado', 'Vazamento nas mangueiras, intercooler ou válvula do turbo.', 'atencao'],
  P0336: ['Sensor de rotação com sinal fora da faixa', 'Sensor, roda fônica ou fiação.', 'atencao'],
  P0341: ['Sensor de fase fora da faixa', 'Sensor, sincronismo ou fiação.', 'atencao'],
  P0443: ['Válvula de purga do EVAP', 'Válvula, fiação ou mangueira.', 'info'],
  P0446: ['EVAP: respiro do tanque', 'Válvula de respiro ou mangueira entupida.', 'info'],
  P0452: ['EVAP: sensor de pressão baixo', 'Sensor ou mangueira.', 'info'],
  P0453: ['EVAP: sensor de pressão alto', 'Sensor ou mangueira.', 'info'],
  P0480: ['Relé da ventoinha 1', 'Relé, fusível ou fiação. Risco de esquentar: acompanhe a temperatura.', 'atencao'],
  P0481: ['Relé da ventoinha 2', 'Relé, fusível ou fiação.', 'atencao'],
  P0501: ['Sensor de velocidade: sinal fora da faixa', 'Sensor, fiação ou painel.', 'atencao'],
  P0510: ['Chave da borboleta (pedal em repouso)', 'Corpo de borboleta ou sensor de posição.', 'atencao'],
  P0524: ['Pressão do óleo muito baixa', 'Pare o motor assim que for seguro e confira o nível do óleo. Rodar assim pode fundir o motor.', 'urgente'],
  P0532: ['Pressão do ar-condicionado baixa', 'Gás do ar ou sensor.', 'info'],
  P0545: ['Sensor de temperatura dos gases de escape', 'Sensor ou fiação.', 'atencao'],
  P0560: ['Tensão do sistema (bateria) fora do normal', 'Bateria, alternador ou fiação.', 'atencao'],
  P0601: ['Memória da central (checksum)', 'Procure um especialista em injeção.', 'atencao'],
  P0606: ['Processador da central', 'Procure um especialista em injeção.', 'atencao'],
  P0650: ['Luz da injeção (circuito)', 'Lâmpada, fiação ou central.', 'info'],
  P0702: ['Câmbio automático: eletrônica', 'Scanner completo do câmbio e especialista.', 'atencao'],
  P0720: ['Sensor de velocidade de saída (câmbio)', 'Sensor ou fiação.', 'atencao'],
  P0741: ['Conversor de torque (câmbio) sem travar', 'Óleo do câmbio, solenoide ou conversor.', 'atencao'],
  U0073: ['Falha na rede de comunicação do carro (CAN)', 'Fiação, módulo ou bateria fraca.', 'atencao'],
  U0101: ['Sem comunicação com o câmbio (TCM)', 'Fiação, fusível ou módulo.', 'atencao'],
  U0140: ['Sem comunicação com a carroceria (BCM)', 'Fiação, fusível ou módulo.', 'atencao'],
  C0035: ['Sensor de roda dianteira esquerda (ABS)', 'Sensor, fiação ou roda fônica. O ABS pode ficar desligado.', 'atencao'],
  C0040: ['Sensor de roda dianteira direita (ABS)', 'Sensor, fiação ou roda fônica. O ABS pode ficar desligado.', 'atencao'],
  U0100: ['Sem comunicação com a injeção (ECM)', 'Fiação, fusível, bateria fraca ou a central.', 'urgente'],
  U0121: ['Sem comunicação com o ABS', 'Fiação, fusível ou módulo do ABS.', 'atencao'],
};

const RANGES: [number, number, string, string][] = [
  [0x000, 0x0ff, 'Medição de ar e combustível', 'Sensores de ar/combustível ou entrada de ar falsa.'],
  [0x100, 0x1ff, 'Medição de ar e combustível', 'Sensores de ar, temperatura ou sonda lambda.'],
  [0x200, 0x2ff, 'Injeção de combustível', 'Bicos, bomba ou fiação.'],
  [0x300, 0x3ff, 'Ignição ou falha de combustão', 'Velas, bobinas, cabos ou sensores de rotação.'],
  [0x400, 0x4ff, 'Controle de emissões', 'Catalisador, EGR, EVAP ou sondas.'],
  [0x500, 0x5ff, 'Velocidade, marcha lenta ou elétrica', 'Sensor de velocidade, marcha lenta ou alimentação.'],
  [0x600, 0x6ff, 'Computador de bordo (central)', 'Central de injeção ou comunicação.'],
  [0x700, 0x8ff, 'Câmbio / transmissão', 'Câmbio automático ou seus sensores.'],
];

const SYSTEM: Record<string, string> = { P: 'Motor/câmbio', C: 'Chassi (freio ABS, suspensão, direção)', B: 'Carroceria (airbag, vidros, painel)', U: 'Comunicação entre módulos' };

/** Texto em português pra um código. Código que não está na lista ganha explicação geral e a recomendação de pesquisar com a marca do carro. */
export function describeDtc(code: string): DtcInfo {
  const c = code.toUpperCase();
  const k = KNOWN[c];
  if (k) return { code: c, title: k[0], hint: k[1], level: k[2] };
  const sys = c[0];
  const n = parseInt(c.slice(2), 16);
  const manuf = c[1] === '1' || c[1] === '3';
  if (sys === 'P' && !manuf) {
    const r = RANGES.find(([a, b]) => n >= a && n <= b);
    if (r) return { code: c, title: r[2], hint: `${r[3]} Procure o código ${c} com a marca do seu carro.`, level: 'atencao' };
  }
  return {
    code: c,
    title: manuf ? `${SYSTEM[sys]} — código do fabricante` : SYSTEM[sys] ?? 'Código desconhecido',
    hint: `Esse código varia por marca. Procure ${c} com o modelo do seu carro.`,
    level: sys === 'B' || sys === 'U' || sys === 'C' ? 'atencao' : 'atencao',
  };
}

export const OBD_ERROR_TEXT: Record<string, string> = {
  obd_sem_resposta: 'O adaptador não respondeu. Confira se está bem encaixado e se é um ELM327 Bluetooth BLE.',
  obd_carro_sem_resposta: 'O adaptador conectou, mas o carro não respondeu. Ligue a ignição (ou o motor) e tente de novo.',
};

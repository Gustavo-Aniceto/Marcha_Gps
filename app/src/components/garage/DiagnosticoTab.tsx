// Aba "Diagnóstico": liga num adaptador OBD (ELM327 Bluetooth BLE) e mostra os códigos de falha, a luz da injeção e dados ao vivo.
// A leitura roda no aparelho (Chrome no Android). Só o resultado (códigos, km, VIN) vai pro histórico do dono; velocidade nem é lida.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Button, Card, ErrorText, Mono } from '../ui';
import { Section } from '../Section';
import { LiveDash } from './LiveDash';
import { db } from '../../lib/db';
import { friendlyError } from '../../lib/errors.ts';
import { useSession } from '../../lib/session';
import { colors } from '../../theme/tokens.ts';
import { PIDS, OBD_ERROR_TEXT, clearCodes, describeDtc, initAdapter, readLive, readSnapshot, reportText, type Gravidade, type Snapshot } from '../../lib/obd.ts';
import { simCar } from '../../lib/obdSim.ts';
import { shareText } from '../../lib/share';
import { connectObd, obdSupported, obdUnsupportedReason, type ObdLink } from '../../lib/obdLink';

interface DiagCar { id: string; make: string; model: string }
interface Scan { id: string; created_at: string; mil: boolean | null; km: number | null; codes: string[]; cleared: boolean }

const LEVEL_COLOR: Record<Gravidade, string> = { info: colors.textMuted, atencao: '#FFB020', urgente: '#FF5C5C' };
const LEVEL_TEXT: Record<Gravidade, string> = { info: 'Leve', atencao: 'Atenção', urgente: 'Urgente' };
const dayText = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

function msgOf(e: unknown): string | null {
  const m = e instanceof Error ? e.message : String(e);
  const name = (e as { name?: string })?.name;
  if (name === 'NotFoundError' || /cancel/i.test(m)) return null;   // fechou a lista de aparelhos
  if (OBD_ERROR_TEXT[m]) return OBD_ERROR_TEXT[m];
  if (m === 'obd_sem_uart') return 'Esse aparelho não parece um adaptador OBD (BLE). Escolha outro da lista.';
  if (name === 'NetworkError' || /GATT|disconnected/i.test(m)) return 'A conexão caiu. Aproxime o celular do adaptador e tente de novo.';
  return 'Não consegui falar com o adaptador. Tente de novo.';
}

export function DiagnosticoTab({ car }: { car: DiagCar }) {
  const { profile } = useSession();
  const supported = obdSupported();
  const linkRef = useRef<ObdLink | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<Scan[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [demo, setDemo] = useState(false);
  const [liveOn, setLiveOn] = useState(false);
  const [dash, setDash] = useState(false);          // modo exibição (painel esportivo)
  const [liveAt, setLiveAt] = useState<number | null>(null);
  const busyRef = useRef(false);
  const sessionStart = useRef<string>(new Date().toISOString());
  useEffect(() => { busyRef.current = !!busy; }, [busy]);

  const loadHistory = useCallback(async () => {
    const { data } = await db.from('car_obd_scans').select('id, created_at, mil, km, codes, cleared').eq('car_id', car.id).order('created_at', { ascending: false }).limit(20);
    setHistory((data ?? []) as Scan[]);
  }, [car.id]);
  useEffect(() => { loadHistory(); }, [loadHistory]);
  useEffect(() => () => { linkRef.current?.close(); linkRef.current = null; }, []);

  async function save(s: Snapshot, cleared = false) {
    if (!profile) return;
    const { data: sheet } = await db.from('car_sheets').select('km').eq('car_id', car.id).maybeSingle();
    const { error: e } = await db.from('car_obd_scans').insert({
      owner_id: profile.id, car_id: car.id, mil: s.mil, km: (sheet as { km: number | null } | null)?.km ?? null,
      codes: s.stored, pending: s.pending, vin: s.vin, cleared,
    });
    if (e) setError(friendlyError(e)); else await loadHistory();
  }

  async function connectAndRead() {
    setError(null); setMsg(null); setBusy('Conectando…');
    try {
      const link = await connectObd();
      link.onClose?.(() => { if (linkRef.current === link) { linkRef.current = null; setName(null); setLiveOn(false); setDash(false); setError('A conexão com o adaptador caiu. Aproxime o celular e conecte de novo.'); } });
      linkRef.current = link; setName(link.name); setDemo(false); sessionStart.current = new Date().toISOString();
      setBusy('Falando com o carro… (ignição ligada)');
      await initAdapter(link.send);
      setBusy('Lendo códigos…');
      const s = await readSnapshot(link.send);
      setSnap(s);
      await save(s);
    } catch (e) {
      linkRef.current?.close(); linkRef.current = null; setName(null);
      const t = msgOf(e); if (t) setError(t);
    } finally { setBusy(null); }
  }

  async function startDemo() {
    setError(null); setMsg(null); setBusy('Lendo o carro de demonstração…');
    const car = simCar({ dtcs: ['P0420', 'P0301'], pending: ['P0171'], notReady: true });
    linkRef.current = { name: 'Demonstração (carro de mentirinha)', send: car.send, close: () => undefined };
    setName('Demonstração (carro de mentirinha)'); setDemo(true);
    try { await initAdapter(car.send); setSnap(await readSnapshot(car.send)); } finally { setBusy(null); }
  }

  async function reread() {
    const link = linkRef.current; if (!link) return;
    setError(null); setMsg(null); setBusy('Lendo códigos…');
    try { const s = await readSnapshot(link.send); setSnap(s); if (!demo) await save(s); }
    catch (e) { const t = msgOf(e); if (t) setError(t); linkRef.current = null; setName(null); }
    finally { setBusy(null); }
  }

  async function refreshLive() {
    const link = linkRef.current; if (!link || !snap) return;
    setBusy('Atualizando…');
    try { setSnap({ ...snap, live: await readLive(link.send) }); } catch (e) { const t = msgOf(e); if (t) setError(t); } finally { setBusy(null); }
  }

  async function clear() {
    const link = linkRef.current; if (!link || !snap) return;
    if (!confirmClear) { setConfirmClear(true); return; }
    setConfirmClear(false); setError(null); setBusy('Apagando códigos…');
    try {
      if (!demo) await save(snap, true);   // o histórico guarda o que foi apagado
      const ok = await clearCodes(link.send);
      if (!ok) { setError('O carro não confirmou. Tente com o motor desligado e a ignição ligada.'); return; }
      const s = await readSnapshot(link.send); setSnap(s);
      setMsg(s.stored.length ? 'Apaguei, mas alguns códigos voltaram na hora: a falha ainda existe.' : 'Códigos apagados. Se a falha ainda existir, a luz volta a acender.');
    } catch (e) { const t = msgOf(e); if (t) setError(t); } finally { setBusy(null); }
  }

  function disconnect() { linkRef.current?.close(); linkRef.current = null; setName(null); setSnap(null); setMsg(null); setConfirmClear(false); setLiveOn(false); setDash(false); setDemo(false); }
  // leitura ao vivo: a cada poucos segundos (mais rápido no modo exibição); nunca duas leituras ao mesmo tempo (some se a conexão cair)
  useEffect(() => {
    if (!liveOn || !snap) return;
    const t = setInterval(async () => {
      const link = linkRef.current;
      if (!link || busyRef.current) return;
      busyRef.current = true;
      try { const l = await readLive(link.send, snap.supported); setSnap((cur) => (cur ? { ...cur, live: l } : cur)); setLiveAt(Date.now()); } catch { setLiveOn(false); setDash(false); } finally { busyRef.current = false; }
    }, dash ? 900 : 3000);
    return () => clearInterval(t);
  }, [liveOn, dash, snap?.supported]);

  async function share() {
    if (!snap) return;
    const km = (await db.from('car_sheets').select('km').eq('car_id', car.id).maybeSingle()).data as { km: number | null } | null;
    const r = await shareText(reportText(`${car.make} ${car.model}`, snap, new Date().toLocaleDateString('pt-BR'), km?.km ?? null));
    setMsg(r === 'copied' ? 'Relatório copiado. É só colar numa conversa.' : r === 'shared' ? null : 'Não consegui compartilhar.');
  }

  async function delScan(id: string) { await db.from('car_obd_scans').delete().eq('id', id); await loadHistory(); }

  const seenBefore = (code: string) => (demo ? undefined : history.find((h) => h.created_at < sessionStart.current && h.codes.includes(code)));
  const all = snap ? [...snap.stored.map((c) => ({ c, pend: false })), ...snap.pending.map((c) => ({ c, pend: true }))] : [];

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 10 }}>
        <Mono>{car.make} {car.model}</Mono>
        {!supported && !name ? (
          <>
            <Body dim>{obdUnsupportedReason()}</Body>
            <Button title="Ver como funciona (demonstração)" variant="secondary" onPress={startDemo} disabled={!!busy} />
          </>
        ) : !name ? (
          <>
            <Body>Plugue o adaptador OBD (ELM327 Bluetooth BLE) na porta do carro, ligue a ignição e toque em conectar.</Body>
            <Button title="Conectar e ler o carro" onPress={connectAndRead} loading={!!busy} disabled={!!busy} />
            <Button title="Ver como funciona (demonstração)" variant="secondary" onPress={startDemo} disabled={!!busy} />
            <Text style={{ color: colors.textDim, fontSize: 12 }}>Funciona no Chrome do Android com adaptador BLE. Adaptador Bluetooth clássico e iPhone ainda não.</Text>
          </>
        ) : (
          <>
            <Text style={{ color: colors.neon, fontWeight: '700' }}>{demo ? name : `Conectado: ${name}`}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button title="Ler de novo" variant="secondary" onPress={reread} disabled={!!busy} /></View>
              <View style={{ flex: 1 }}><Button title="Desconectar" variant="secondary" onPress={disconnect} disabled={!!busy} /></View>
            </View>
          </>
        )}
        {busy && <Text style={{ color: colors.textMuted }} accessibilityLiveRegion="polite">{busy}</Text>}
        <ErrorText>{error}</ErrorText>
        {msg && <Text style={{ color: colors.neon, fontWeight: '700' }} accessibilityLiveRegion="polite">{msg}</Text>}
      </Card>

      {snap && (
        <>
          <Card style={{ gap: 6 }}>
            <Text style={{ color: snap.mil ? '#FFB020' : colors.neon, fontSize: 16, fontWeight: '800' }}>
              {snap.mil == null ? 'Luz da injeção: sem informação' : snap.mil ? 'Luz da injeção: acesa' : 'Luz da injeção: apagada'}
            </Text>
            <Text style={{ color: colors.textDim }}>
              {all.length === 0 ? 'Nenhum código de falha guardado.' : `${all.length} código${all.length > 1 ? 's' : ''} encontrado${all.length > 1 ? 's' : ''}.`}
            </Text>
            {snap.vin && <Text style={{ color: colors.textMuted, fontSize: 12 }}>Chassi (VIN): {snap.vin}</Text>}
          </Card>

          {all.map(({ c, pend }) => {
            const d = describeDtc(c); const before = seenBefore(c);
            return (
              <Card key={c} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>{c}</Text>
                  <View style={{ borderWidth: 1, borderColor: LEVEL_COLOR[d.level], borderRadius: 14, paddingHorizontal: 10, paddingVertical: 3 }}>
                    <Text style={{ color: LEVEL_COLOR[d.level], fontSize: 12, fontWeight: '800' }}>{LEVEL_TEXT[d.level]}</Text>
                  </View>
                  {pend && <Text style={{ color: colors.textMuted, fontSize: 12 }}>pendente</Text>}
                </View>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{d.title}</Text>
                <Text style={{ color: colors.textDim, fontSize: 13 }}>{d.hint}</Text>
                {before && <Text style={{ color: '#FFB020', fontSize: 12 }}>Já apareceu em {dayText(before.created_at)}.</Text>}
              </Card>
            );
          })}

          <Section title="Dados ao vivo" defaultOpen={Object.keys(snap.live).length > 0}>
            <View style={{ gap: 8 }}>
              {PIDS.filter((p) => snap.live[p.key] != null).map((p) => (
                <View key={p.pid} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: colors.textDim }}>{p.label}</Text>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{String(snap.live[p.key]).replace('.', ',')} {p.unit}</Text>
                </View>
              ))}
              {Object.keys(snap.live).length === 0 && <Body dim>O carro não informou dados ao vivo.</Body>}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button title="Atualizar" variant="secondary" onPress={refreshLive} disabled={!!busy} /></View>
                <View style={{ flex: 1 }}><Button title={liveOn ? 'Parar ao vivo' : 'Ao vivo'} variant={liveOn ? 'primary' : 'secondary'} onPress={() => setLiveOn((v) => !v)} disabled={!!busy} /></View>
              </View>
              {Object.keys(snap.live).length > 0 && (
                <Button title="Modo exibição (painel)" onPress={() => { setLiveOn(true); setLiveAt(Date.now()); setDash(true); }} disabled={!!busy} />
              )}
            </View>
          </Section>

          {snap.freeze && (
            <Section title={`Como o motor estava na falha (${snap.freeze.code})`} defaultOpen={false}>
              <View style={{ gap: 8 }}>
                {PIDS.filter((p) => snap.freeze!.live[p.key] != null).map((p) => (
                  <View key={p.pid} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: colors.textDim }}>{p.label}</Text>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{String(snap.freeze!.live[p.key]).replace('.', ',')} {p.unit}</Text>
                  </View>
                ))}
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Ajuda o mecânico a ver em que situação a falha apareceu (motor frio ou quente, em carga etc.).</Text>
              </View>
            </Section>
          )}

          {snap.readiness.length > 0 && (
            <Section title={`Prontidão para inspeção · ${snap.readiness.filter((r) => !r.ready).length} incompleto${snap.readiness.filter((r) => !r.ready).length === 1 ? '' : 's'}`} defaultOpen={false}>
              <View style={{ gap: 8 }}>
                {snap.readiness.map((r) => (
                  <View key={r.name} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: colors.textDim }}>{r.name}</Text>
                    <Text style={{ color: r.ready ? colors.neon : '#FFB020', fontWeight: '700' }}>{r.ready ? 'Completo' : 'Incompleto'}</Text>
                  </View>
                ))}
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Monitor incompleto é normal logo depois de apagar códigos ou trocar a bateria: o carro precisa rodar alguns dias pra completar.</Text>
              </View>
            </Section>
          )}

          <Button title="Compartilhar relatório (pro mecânico)" variant="secondary" onPress={share} />

          {all.length > 0 && !demo && (
            <Card style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Apagar códigos</Text>
              <Text style={{ color: colors.textDim, fontSize: 12 }}>
                Isso apaga o aviso, não conserta a falha: se o problema continuar, o código volta. O que foi lido já ficou no histórico. Faça isso só com o carro parado.
              </Text>
              <Button title={confirmClear ? 'Toque de novo para apagar' : 'Apagar códigos e a luz'} variant={confirmClear ? 'warn' : 'secondary'} onPress={clear} disabled={!!busy} />
            </Card>
          )}
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>Os textos são um guia geral do que o código costuma indicar. Não substituem o diagnóstico de um mecânico.</Text>
        </>
      )}

      <Section title={`Histórico · ${history.length}`} defaultOpen={false}>
        <View style={{ gap: 8 }}>
          {history.length === 0 && <Body dim>Cada leitura fica guardada aqui, só pra você.</Body>}
          {history.map((h) => (
            <View key={h.id} style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 12, gap: 4, backgroundColor: colors.panelAlt }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{dayText(h.created_at)}{h.km != null ? ` · ${String(h.km).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} km` : ''}</Text>
              <Text style={{ color: colors.textDim, fontSize: 13 }}>{h.codes.length ? h.codes.join(', ') : 'Sem códigos'}{h.cleared ? ' · apagados depois' : ''}</Text>
              <Text onPress={() => delScan(h.id)} accessibilityRole="button" style={{ color: colors.textMuted, fontSize: 12, paddingVertical: 6 }}>Remover do histórico</Text>
            </View>
          ))}
        </View>
      </Section>
      {snap && <LiveDash visible={dash} live={snap.live} liveAt={liveAt} carName={`${car.make} ${car.model}`} onClose={() => setDash(false)} />}
    </View>
  );
}

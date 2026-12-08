import test from 'node:test';
import assert from 'node:assert/strict';
import { MAINT_PRESETS, attentionCount, groupMaintenance, maintenanceStatus, nextText, parseKm, soonDays, soonKm, type MaintItem } from '../maintenance.ts';

const item = (o: Partial<MaintItem> = {}): MaintItem => ({ id: 'x', kind: 'oleo', title: 'Óleo do motor', interval_km: 10000, interval_days: 365, last_km: 70500, last_on: '2026-06-01', ...o });
const TODAY = '2026-12-08';

test('cuidados: estados por km e por dia (igual ao banco)', () => {
  assert.equal(maintenanceStatus(item(), 81000, TODAY).state, 'vencida');                       // 80.500 < 81.000
  assert.equal(maintenanceStatus(item(), 81000, TODAY).text, 'Passou 500 km');
  assert.equal(maintenanceStatus(item({ last_km: 75000 }), 81000, TODAY).state, 'em_dia');
  assert.equal(maintenanceStatus(item({ last_km: 71500 }), 81000, TODAY).state, 'em_breve');   // faltam 500
  assert.equal(maintenanceStatus(item({ interval_km: null, last_km: null, last_on: '2025-12-20' }), null, TODAY).state, 'em_breve');
  assert.equal(maintenanceStatus(item({ interval_km: null, last_km: null, last_on: '2025-12-01' }), null, TODAY).state, 'vencida');
  assert.equal(maintenanceStatus(item({ last_km: null, last_on: null }), 81000, TODAY).state, 'sem_registro');
  assert.equal(maintenanceStatus(item({ interval_days: null, last_on: null }), null, TODAY).state, 'sem_registro');   // km sem o km atual
});

test('cuidados: janela de "em breve" e textos', () => {
  assert.equal(soonKm(10000), 1000); assert.equal(soonKm(2000), 300); assert.equal(soonKm(60000), 1000);
  assert.equal(soonDays(365), 30); assert.equal(soonDays(30), 7);
  const venc = maintenanceStatus(item({ interval_km: null, last_km: null, last_on: '2025-12-01' }), null, TODAY);
  assert.equal(venc.text, 'Venceu há 7 dias');
  const brev = maintenanceStatus(item({ last_km: 71500 }), 81000, TODAY);
  assert.match(brev.text, /^Faltam 500 km/);
  assert.match(nextText(brev), /^Próxima: 81\.500 km ou /);
});

test('cuidados: agrupa por urgência e conta o que pede atenção', () => {
  const list = [
    item({ id: 'a', title: 'Filtro de óleo', last_km: 78000 }),              // em dia
    item({ id: 'b', title: 'Óleo do motor' }),                                // vencida
    item({ id: 'c', title: 'Bateria 12V', interval_km: null, last_km: null, last_on: '2023-12-20' }), // vencida há pouco? 3 anos? 
    item({ id: 'd', title: 'Pneus', last_km: null, last_on: null }),          // sem registro
  ];
  const g = groupMaintenance(list, 81000, TODAY);
  assert.deepEqual(g.map((x) => x.state), ['vencida', 'em_dia', 'sem_registro']);
  assert.equal(g[0].label, 'Agora');
  assert.equal(attentionCount(list, 81000, TODAY), 2);
});

test('cuidados: sugestões completas e leitura de km', () => {
  for (const p of MAINT_PRESETS) assert.ok(p.km != null || p.days != null, p.id);
  assert.ok(MAINT_PRESETS.some((p) => p.id === 'oleo') && MAINT_PRESETS.some((p) => p.id === 'pastilhas') && MAINT_PRESETS.some((p) => p.id === 'bateria'));
  assert.equal(parseKm('81.000'), 81000); assert.equal(parseKm(''), null); assert.equal(parseKm('9999999'), null);
});

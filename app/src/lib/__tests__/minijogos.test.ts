import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameKey, baseGame, layoutOfKey, DB_LAYOUTS, DRAG_LAYOUTS } from '../gameLayouts.ts';
import { DRIFT_LAYOUTS } from '../driftPhysics.ts';
import { TRACKS, trackById, decoDots } from '../gameTracks.ts';
import { SHIFT_LOCK_S, shiftQuality, HP_DEFAULT, HP_MAX, HP_MIN, clampHp, DRAG_MAX_MS, DRAG_MIN_MS, GREEN_ZONE, TRACK_M, formatEt, ghostDistance, inGreen, newRace, raceTimeMs, reactionVerdict, shiftUp, step } from '../dragRace.ts';
import { DRIFT_MAX_POINTS, RUN_SECONDS, newDrift, step as dstep, totalScore, verdict, ARENA_R, CONE_R, type DriftInput } from '../driftPhysics.ts';

test('arrancada: trocar na faixa verde é melhor que cedo demais ou colado no limite', () => {
  const certo = raceTimeMs(0.93, 150), cedo = raceTimeMs(0.7, 150), tarde = raceTimeMs(1.0, 150);
  assert.ok(certo < cedo - 1000, `${certo} x ${cedo}`);
  assert.ok(certo < tarde, `${certo} x ${tarde}`);
});

test('arrancada: o melhor tempo possível fica dentro do que o banco aceita', () => {
  const melhor = raceTimeMs([0.93, 0.93, 0.93, 0.93], 0, 1000);
  assert.ok(melhor >= DRAG_MIN_MS + 500, `${melhor}`); // nem o carro mais forte do jogo chega no piso do banco
  assert.ok(raceTimeMs(0.5, 800, 40) < DRAG_MAX_MS); // nem o mais fraco, fazendo tudo errado, estoura o teto
});

test('arrancada: sem trocar de marcha o carro bate no corte de giro e não passa dos 402 m rápido', () => {
  let s = newRace(); let n = 0;
  while (!s.done && n++ < 240 * 40) s = step(s, 1 / 240);
  assert.ok(s.limiter || s.done);
  assert.ok(s.t > 15, 'só na primeira marcha demora demais');
  assert.equal(shiftUp({ ...s, gear: 4 }).gear, 4);
});

test('arrancada: troca dá perda maior fora da faixa verde; distância termina em 402 m', () => {
  const a = shiftUp({ ...newRace(), v: 24, gear: 0, rpm: 0.92 });
  const b = shiftUp({ ...newRace(), v: 12, gear: 0, rpm: 0.46 });
  assert.ok(b.lock > a.lock);
  assert.ok(inGreen(0.9) && !inGreen(GREEN_ZONE[0] - 0.01) && !inGreen(GREEN_ZONE[1] + 0.01));
  let s = newRace(); let n = 0;
  while (!s.done && n++ < 240 * 60) { if (s.rpm >= 0.93) s = shiftUp(s); s = step(s, 1 / 240); }
  assert.equal(s.d, TRACK_M);
});

test('arrancada: textos e fantasma', () => {
  assert.equal(reactionVerdict(null).tone, 'ruim');
  assert.equal(reactionVerdict(180).tone, 'bom');
  assert.equal(formatEt(10628), '10,628 s');
  assert.equal(ghostDistance(10000, 0), 0);
  assert.equal(ghostDistance(10000, 20000), TRACK_M);
  assert.ok(ghostDistance(10000, 5000) < TRACK_M / 2);
});

// robô simples: gira pra um lado e puxa o freio de mão de tempos em tempos
function play(bot: (t: number, s: ReturnType<typeof newDrift>) => DriftInput) {
  let s = newDrift(); const dt = 1 / 60; let n = 0;
  while (!s.done && n++ < 60 * 70) {
    s = dstep(s, bot(s.t, s), dt);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.vx), 'número quebrou');
    const d = Math.hypot(s.x, s.y);
    assert.ok(d <= ARENA_R + 0.01 && d >= CONE_R - 0.01, `saiu da arena: ${d}`);
  }
  return s;
}

test('drift: parado ou reto não pontua; o jogo acaba em 60 s', () => {
  const reto = play(() => ({ steer: 0, handbrake: false }));
  assert.ok(reto.done && reto.t >= RUN_SECONDS - 0.02);
  assert.ok(totalScore(reto) < 200, `${totalScore(reto)}`);
});

test('drift: derrapar em círculo pontua e dá mais que bater toda hora', () => {
  const bom = play((t) => ({ steer: 1, handbrake: Math.floor(t * 2) % 3 === 0 }));
  const ruim = play(() => ({ steer: 0, handbrake: true }));
  assert.ok(totalScore(bom) > 500, `bom ${totalScore(bom)}`);
  assert.ok(totalScore(bom) > totalScore(ruim));
  assert.ok(totalScore(bom) < DRIFT_MAX_POINTS);
  assert.ok(bom.bestChain > 0);
});

test('drift: bater zera a sequência em andamento', () => {
  let s = { ...newDrift(), pending: 900, driftT: 3, mult: 3, drifting: true, x: ARENA_R - 1.6, y: 0, vx: 15, vy: 0 };
  s = dstep(s, { steer: 0, handbrake: false }, 1 / 60);
  assert.equal(s.pending, 0);
  assert.equal(s.hits, 1);
  assert.equal(verdict(0), 'Aquecendo os pneus');
  assert.equal(verdict(20000), 'Lenda do drift');
});

test('potência: mais cv corre mais, com ganho que diminui, e a ficha é limitada', () => {
  const t = [60, 150, 400, 700, 1000].map((hp) => raceTimeMs(0.93, 150, hp));
  for (let i = 1; i < t.length; i++) assert.ok(t[i] < t[i - 1], `${t}`);
  assert.ok(t[0] - t[1] > t[3] - t[4], 'quem tem pouco cv ganha mais com cada cv a mais');
  assert.equal(clampHp(null), HP_DEFAULT);
  assert.equal(clampHp(5), HP_MIN);
  assert.equal(clampHp(3000), HP_MAX);
});

test('potência no drift: carro forte chega mais longe que o fraco; tudo dentro do teto do banco', () => {
  const run = (hp: number) => {
    let s = newDrift(hp);
    for (let i = 0; i < 60 * 62 && !s.done; i++) s = dstep(s, { steer: 1, handbrake: Math.floor(i / 30) % 3 === 0 }, 1 / 60);
    return s;
  };
  const fraco = run(60), forte = run(600), maximo = run(3000);
  assert.ok(forte.hp > fraco.hp && maximo.hp === HP_MAX);
  assert.ok(totalScore(forte) > totalScore(fraco), `${totalScore(fraco)} x ${totalScore(forte)}`);
  assert.ok(totalScore(maximo) < DRIFT_MAX_POINTS);
});

test('arrancada: qualidade da troca e giro caindo com a embreagem pisada', () => {
  assert.equal(shiftQuality(0.92), 'perfeita');
  assert.equal(shiftQuality(0.85), 'boa');
  assert.equal(shiftQuality(0.7), 'cedo');
  assert.equal(shiftQuality(0.4), 'muito_cedo');
  assert.equal(shiftQuality(0.99), 'tarde');
  assert.equal(shiftQuality(0.9, true), 'tarde');
  assert.ok(SHIFT_LOCK_S.perfeita < SHIFT_LOCK_S.cedo && SHIFT_LOCK_S.cedo < SHIFT_LOCK_S.muito_cedo);
  let s = shiftUp({ ...newRace(), gear: 0, v: 24, rpm: 0.92 });
  assert.equal(s.lastShift, 'perfeita');
  const r0 = s.rpm;
  for (let i = 0; i < 6; i++) s = step(s, 1 / 240);
  assert.ok(s.rpm < r0, 'o giro cai durante a troca');
  assert.ok(s.rpm >= 24 / 41 - 0.05, 'e para perto do giro da nova marcha');
  assert.ok(raceTimeMs(0.9, 200, 400) < raceTimeMs(0.65, 200, 400), 'trocar cedo demais custa tempo');
});

test('pistas: 5 opções, ids únicos, padrão e pontos decorativos fixos', () => {
  assert.equal(TRACKS.length, 5);
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, 5);
  assert.equal(trackById('nao-existe').id, 'autodromo');
  assert.equal(trackById('chuva').name, 'Chuva');
  assert.deepEqual(decoDots('sand', 40), decoDots('sand', 40));
  assert.equal(decoDots('none', 40).length, 0);
  for (const d of decoDots('sand', 40)) assert.ok(Math.hypot(d.x, d.y) <= 40);
});

test('desenhos de pista: chaves do banco e cones respeitados', () => {
  assert.equal(gameKey('drift', 'padrao'), 'drift');
  assert.equal(gameKey('drift', 'oito'), 'drift:oito');
  assert.equal(gameKey('arrancada', 'meia'), 'arrancada:meia');
  assert.equal(gameKey('arrancada', 'oito'), 'arrancada'); // desenho que não existe nesse jogo volta pro padrão
  assert.equal(baseGame('drift:rosca'), 'drift');
  assert.equal(layoutOfKey('arrancada:oitava'), 'oitava');
  assert.equal(DRIFT_LAYOUTS.map((l) => l.id).slice(1).join(), DB_LAYOUTS.drift.join());
  assert.equal(DRAG_LAYOUTS.map((l) => l.id).slice(1).join(), DB_LAYOUTS.arrancada.join());
  for (const l of DRIFT_LAYOUTS) {
    let s = newDrift(300, l); const dt = 1 / 60;
    for (let i = 0; i < 60 * 60 && !s.done; i++) {
      s = dstep(s, { steer: i % 240 < 120 ? 1 : -1, handbrake: Math.floor(i / 30) % 3 === 0 }, dt);
      assert.ok(Math.hypot(s.x, s.y) <= ARENA_R + 0.01, `${l.id}: saiu da arena`);
      for (const c of l.cones) assert.ok(Math.hypot(s.x - c.x, s.y - c.y) >= c.r - 0.01, `${l.id}: entrou no cone`);
    }
  }
  // 1/8 de milha é bem mais rápida que 1/2 milha
  assert.ok(raceTimeMs(0.92, 150, 400, 201) < raceTimeMs(0.92, 150, 400, 402));
  assert.ok(raceTimeMs(0.92, 150, 400, 402) < raceTimeMs(0.92, 150, 400, 804));
  assert.ok(raceTimeMs(0.92, 150, 1000, 804) >= 11000 + 1000); // nem o melhor passa do piso do banco
  assert.ok(raceTimeMs(0.92, 150, 1000, 201) >= 5000 + 500);
  assert.equal(ghostDistance(10000, 20000, 804), 804);
});

test('drift: segurar o esterço mantém a curva por vários segundos, em qualquer potência', () => {
  for (const hp of [60, 300, 599, 1000]) {
    let s = { ...newDrift(hp), x: -25, y: 0, vx: 0, vy: -9, h: -Math.PI / 2 };
    let girou = 0, ultimo = s.h;
    for (let i = 0; i < 60 * 6; i++) { s = dstep(s, { steer: -1, handbrake: false }, 1 / 60); girou += Math.abs(s.h - ultimo); ultimo = s.h; }
    assert.ok(girou > 8, `${hp} cv: girou só ${girou.toFixed(1)} rad em 6 s`); // ~2 rad/s: nunca "solta" sozinho
  }
});

test('drift: carro com menos de 600 cv chega numa velocidade que dá pra derrapar, e mais cv = mais velocidade final até 1000', () => {
  const vFinal = (hp: number) => {
    let s = { ...newDrift(hp), x: -30, y: 0, vx: 0, vy: -9, h: -Math.PI / 2 };
    let pico = 0;
    for (let i = 0; i < 60 * 6; i++) { s = dstep(s, { steer: -1, handbrake: false }, 1 / 60); if (s.t > 2) pico = Math.max(pico, Math.hypot(s.vx, s.vy)); }
    return pico;
  };
  assert.ok(vFinal(150) >= 12 && vFinal(400) >= 15);
  const v = [150, 400, 600, 800, 1000].map(vFinal);
  for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], `${v}`);
  assert.ok(v[4] - v[2] > 3, '600 → 1000 cv ainda faz diferença na velocidade');
  // e até com pouca potência o carro entra em drift segurando o esterço
  let s = { ...newDrift(150), x: -25, y: 0, vx: 0, vy: -9, h: -Math.PI / 2 }, driftT = 0;
  for (let i = 0; i < 60 * 6; i++) { s = dstep(s, { steer: -1, handbrake: false }, 1 / 60); if (s.drifting) driftT += 1 / 60; }
  assert.ok(driftT > 2, `${driftT}`);
});

test('drift: passar perto da parede em drift dá pontos extras; bater zera', () => {
  const rodar = (r: number) => {
    let s = { ...newDrift(600), x: r, y: 0, vx: 0, vy: 18, h: Math.PI / 2 + 0.5, mult: 1 };
    for (let i = 0; i < 30; i++) s = dstep(s, { steer: 0, handbrake: true }, 1 / 60);
    return s;
  };
  const perto = rodar(ARENA_R - 3.5), longe = rodar(ARENA_R - 15);
  assert.ok(perto.bonus > 0 && longe.bonus === 0, `${perto.bonus} ${longe.bonus}`);
  assert.ok(perto.hits === 0);
  const bateu = dstep({ ...perto, x: ARENA_R - 1.6, y: 0, vx: 15, vy: 0 }, { steer: 0, handbrake: false }, 1 / 60);
  assert.equal(bateu.bonus, 0);
});

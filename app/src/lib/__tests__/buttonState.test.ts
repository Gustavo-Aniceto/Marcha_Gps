import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buttonA11y, buttonText, createPressGuard, holdMs, isThenable, phaseFromProps, settle,
  DOUBLE_TAP_LOCK_MS, SHAKE_STEPS, PRESS_SCALE,
} from '../buttonState.ts';

test('toque duplo em ação síncrona dispara uma vez só', async () => {
  let t = 1000; let n = 0;
  const g = createPressGuard(() => t);
  assert.equal(await g.run(() => { n++; }), 'sync');
  assert.equal(await g.run(() => { n++; }), 'skipped');
  assert.equal(n, 1);
  t += DOUBLE_TAP_LOCK_MS + 1;
  assert.equal(await g.run(() => { n++; }), 'sync');
  assert.equal(n, 2);
});

test('ação assíncrona trava até terminar e avisa as fases', async () => {
  let t = 0; let n = 0; const phases: string[] = [];
  const g = createPressGuard(() => t);
  let done!: () => void;
  const p = g.run(() => { n++; return new Promise<void>((r) => { done = r; }); }, (f) => phases.push(f));
  assert.equal(g.busy, true);
  assert.equal(await g.run(() => { n++; }), 'skipped');
  done();
  assert.equal(await p, 'ok');
  assert.deepEqual(phases, ['loading', 'success']);
  assert.equal(n, 1);
  assert.equal(g.busy, false);
});

test('promessa que falha vira erro e destrava (dá pra tentar de novo)', async () => {
  let t = 0; const phases: string[] = [];
  const g = createPressGuard(() => t);
  assert.equal(await g.run(() => Promise.reject(new Error('x')), (f) => phases.push(f)), 'error');
  assert.deepEqual(phases, ['loading', 'error']);
  t += 500;
  assert.equal(await g.run(() => Promise.resolve()), 'ok');
});

test('erro síncrono sobe, mas não deixa o botão preso', async () => {
  let t = 0;
  const g = createPressGuard(() => t);
  await assert.rejects(() => g.run(() => { throw new Error('boom'); }));
  assert.equal(g.busy, false);
  t += 500;
  assert.equal(await g.run(() => {}), 'sync');
});

test('isThenable', () => {
  assert.equal(isThenable(Promise.resolve()), true);
  assert.equal(isThenable({ then() {} }), true);
  assert.equal(isThenable(null), false);
  assert.equal(isThenable(3), false);
  assert.equal(isThenable(undefined), false);
});

test('leitor de tela fala o estado em cada fase', () => {
  assert.equal(buttonA11y({ title: 'Publicar', phase: 'idle' }).label, 'Publicar');
  const l = buttonA11y({ title: 'Publicar', phase: 'loading' });
  assert.equal(l.label, 'Publicar, carregando'); assert.equal(l.busy, true); assert.equal(l.disabled, true);
  assert.equal(buttonA11y({ title: 'Publicar', phase: 'success', successLabel: 'Publicado' }).label, 'Publicado');
  assert.match(buttonA11y({ title: 'Publicar', phase: 'error' }).label, /Deu erro/);
  assert.equal(buttonA11y({ title: 'Publicar', phase: 'idle', disabled: true, disabledReason: 'Escreva algo primeiro' }).label,
    'Publicar, indisponível. Escreva algo primeiro');
  assert.equal(buttonA11y({ title: 'Publicar', phase: 'idle', disabled: true }).label, 'Publicar, indisponível');
});

test('leitor de tela fala o progresso real do envio', () => {
  assert.equal(buttonA11y({ title: 'Postar', phase: 'loading', progress: 42 }).label, 'Postar, enviando, 42 por cento');
  assert.equal(buttonA11y({ title: 'Postar', phase: 'loading', progress: 140 }).label, 'Postar, enviando, 100 por cento');
});

test('texto visível: motivo do cinza aparece escrito', () => {
  assert.equal(buttonText({ title: 'Publicar', phase: 'idle', disabled: true, disabledReason: 'Escreva algo' }), 'Escreva algo');
  assert.equal(buttonText({ title: 'Publicar', phase: 'idle', disabled: true }), 'Publicar');
  assert.equal(buttonText({ title: 'Publicar', phase: 'idle', disabledReason: 'Escreva algo' }), 'Publicar');
  assert.equal(buttonText({ title: 'Salvar', phase: 'success', successText: 'Salvo' }), 'Salvo');
  assert.equal(buttonText({ title: 'Salvar', phase: 'success' }), 'Pronto');
});

test('tempos e constantes', () => {
  assert.equal(settle('success'), 'idle');
  assert.equal(settle('error'), 'idle');
  assert.equal(settle('loading'), 'loading');
  assert.ok(holdMs('success') >= 1000 && holdMs('success') <= 1500);
  assert.equal(holdMs('idle'), 0);
  assert.equal(phaseFromProps({ loading: true, own: 'success' }), 'loading');
  assert.equal(phaseFromProps({ own: 'error' }), 'error');
  assert.equal(SHAKE_STEPS[SHAKE_STEPS.length - 1], 0);
  assert.ok(PRESS_SCALE > 0.9 && PRESS_SCALE < 1);
});

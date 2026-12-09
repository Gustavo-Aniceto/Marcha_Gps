import test from 'node:test';
import assert from 'node:assert/strict';
import { createUndoable, UNDO_MS, type Timers } from '../undo.ts';

function fake() {
  let next = 1; const q = new Map<number, () => void>();
  const timers: Timers = { set: (fn) => { const id = next++; q.set(id, fn); return id; }, clear: (id) => { q.delete(id as number); } };
  return { timers, fire: () => { for (const [id, fn] of [...q]) { q.delete(id); fn(); } }, pending: () => q.size };
}

test('apaga de verdade só quando o tempo acaba', () => {
  const f = fake(); let n = 0;
  const u = createUndoable(() => { n++; }, UNDO_MS, f.timers);
  assert.equal(n, 0); assert.equal(u.state, 'pending');
  f.fire();
  assert.equal(n, 1); assert.equal(u.state, 'done');
});

test('desfazer cancela e nada é apagado', () => {
  const f = fake(); let n = 0;
  const u = createUndoable(() => { n++; }, UNDO_MS, f.timers);
  assert.equal(u.undo(), true);
  f.fire();
  assert.equal(n, 0); assert.equal(u.state, 'undone'); assert.equal(f.pending(), 0);
  assert.equal(u.undo(), false);
});

test('sair da tela apaga na hora, uma vez só', () => {
  const f = fake(); let n = 0;
  const u = createUndoable(() => { n++; }, UNDO_MS, f.timers);
  assert.equal(u.flush(), true);
  assert.equal(u.flush(), false);
  f.fire();
  assert.equal(n, 1);
  assert.equal(u.undo(), false);
});

test('tempo padrão é de 5 segundos', () => assert.equal(UNDO_MS, 5000));

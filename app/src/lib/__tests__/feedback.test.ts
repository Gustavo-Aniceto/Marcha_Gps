import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEDBACK_KINDS, FEEDBACK_MAX, cleanFeedback, feedbackProblem, kindLabel, statusLabel } from '../feedback.ts';

test('tipos iguais aos do banco', () => {
  assert.deepEqual(FEEDBACK_KINDS.map((k) => k.value).sort(), ['duvida', 'elogio', 'problema', 'sugestao']);
  assert.equal(kindLabel('duvida'), 'Dúvida');
});

test('mensagem: vazia, curta, boa e grande demais', () => {
  assert.match(feedbackProblem('')!, /Escreve/);
  assert.match(feedbackProblem('   oi   ')!, /mínimo 5/);
  assert.equal(feedbackProblem('  Filtro de eventos por cidade  '), null);
  assert.equal(feedbackProblem('a'.repeat(FEEDBACK_MAX)), null);
  assert.match(feedbackProblem('a'.repeat(FEEDBACK_MAX + 1))!, /Encurta/);
  assert.equal(cleanFeedback('  oi  '), 'oi');
});

test('rótulos de situação', () => {
  assert.equal(statusLabel('respondido'), 'Respondida');
  assert.equal(statusLabel('novo'), 'Enviada');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';

// só as partes puras (sem AsyncStorage)
const { formatInviteCode, inviteStatusText } = await import('../pendingInviteText.ts');

test('formata o código do convite enquanto digita', () => {
  assert.equal(formatInviteCode('7b2e'), '7B2E');
  assert.equal(formatInviteCode('7b2e4f9a'), '7B2E-4F9A');
  assert.equal(formatInviteCode('7B2E-4F9A'), '7B2E-4F9A');
  assert.equal(formatInviteCode(' 7b 2e-4f9a99 '), '7B2E-4F9A');
  assert.equal(formatInviteCode('7b2e4'), '7B2E-4');
  assert.equal(formatInviteCode('oo1l-aaaa'), '0011-AAAA', 'O vira 0, I/L viram 1');
  assert.equal(formatInviteCode('xyz7'), '7', 'letra que não existe no código nem entra');
});

test('mensagens do convite', () => {
  assert.match(inviteStatusText('usado'), /já foi usado/);
  assert.match(inviteStatusText('vencido'), /venceu/);
  assert.match(inviteStatusText('nao_existe'), /não encontrado/);
});

test('sem convite: aviso e quando mostrar', async () => {
  const { NO_INVITE, missingInvite } = await import('../pendingInviteText.ts');
  assert.equal(missingInvite(''), true);
  assert.equal(missingInvite('7B2E'), true);
  assert.equal(missingInvite('7b2e4f9a'), false);
  assert.match(NO_INVITE.title, /só com convite/);
  assert.match(NO_INVITE.text, /busque um membro/);
});

test('código pela metade diz quanto falta', async () => {
  const { partialInviteText } = await import('../pendingInviteText.ts');
  assert.equal(partialInviteText(''), null);
  assert.equal(partialInviteText('7B2E-4F9A'), null);
  assert.match(partialInviteText('7B2E-4F')!, /Faltam 2 caracteres/);
  assert.match(partialInviteText('7B2E-4F9')!, /Falta 1 caractere:/);
});

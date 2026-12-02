import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanOtp, cleanUsername, emailProblem, googleReturnText, maskEmail, parseLastLogin, resendWait, RESEND_SECONDS,
  sinceText, suggestEmail, usernameProblem,
} from '../loginForm.ts';

test('e-mail: diz o que falta', () => {
  assert.equal(emailProblem('fulano@gmail.com'), null);
  assert.equal(emailProblem('  fulano@uol.com.br '), null);
  assert.match(emailProblem('')!, /Digite/);
  assert.match(emailProblem('fulano gmail.com')!, /espaço/);
  assert.match(emailProblem('fulanogmail.com')!, /@/);
  assert.match(emailProblem('a@b@c.com')!, /só tem um @/);
  assert.match(emailProblem('@gmail.com')!, /começo/);
  assert.match(emailProblem('fulano@')!, /final/);
  assert.match(emailProblem('fulano@gmail')!, /final/);
  assert.match(emailProblem('fulano@gmail..com')!, /final/);
});

test('e-mail: sugere a correção de erro de digitação comum', () => {
  assert.equal(suggestEmail('Fulano@gmial.com'), 'fulano@gmail.com');
  assert.equal(suggestEmail('fulano@hotmail.con'), 'fulano@hotmail.com');
  assert.equal(suggestEmail('fulano@gmail.com'), null);
  assert.equal(suggestEmail('fulano'), null);
});

test('código: só 6 números, mesmo colando texto', () => {
  assert.equal(cleanOtp('Seu código: 123 456'), '123456');
  assert.equal(cleanOtp('1234567'), '123456');
  assert.equal(cleanOtp('ab'), '');
});

test('reenviar código só depois da espera', () => {
  assert.equal(resendWait(null, 1000), 0);
  assert.equal(resendWait(0 + 1, 1), RESEND_SECONDS);
  assert.equal(resendWait(1000, 1000 + 10_000), RESEND_SECONDS - 10);
  assert.equal(resendWait(1000, 1000 + 999_000), 0);
});

test('e-mail mascarado no "último acesso"', () => {
  assert.equal(maskEmail('gustavo@gmail.com'), 'g••••o@gmail.com');
  assert.equal(maskEmail('ab@x.com'), 'a•@x.com');
  assert.equal(maskEmail('abc@x.com'), 'a•c@x.com');
  assert.equal(maskEmail(null), '');
});

test('último acesso guardado: aceita só o formato certo', () => {
  assert.deepEqual(parseLastLogin('{"method":"google","email":"a@b.com","at":5}'), { method: 'google', email: 'a@b.com', at: 5 });
  assert.equal(parseLastLogin('{"method":"facebook","at":5}'), null);
  assert.equal(parseLastLogin('{"method":"email"}'), null);
  assert.equal(parseLastLogin('lixo'), null);
  assert.equal(parseLastLogin(null), null);
  assert.equal(parseLastLogin('{"method":"email","email":"semarroba","at":1}')!.email, null);
});

test('tempo desde o último acesso', () => {
  const now = Date.UTC(2026, 11, 2, 12);
  assert.equal(sinceText(now - 30_000, now), 'agora há pouco');
  assert.equal(sinceText(now - 15 * 60_000, now), 'há 15 min');
  assert.equal(sinceText(now - 5 * 3_600_000, now), 'há 5 h');
  assert.equal(sinceText(now - 30 * 3_600_000, now), 'ontem');
  assert.equal(sinceText(now - 6 * 86_400_000, now), 'há 6 dias');
  assert.equal(sinceText(now - 70 * 86_400_000, now), 'há 2 meses');
});

test('nome de usuário: limpa enquanto digita e confere igual ao banco', () => {
  assert.equal(cleanUsername('Vinícius Fixa!'), 'vinicius.fixa');
  assert.equal(cleanUsername('JOÃO_GTi'), 'joao_gti');
  assert.equal(cleanUsername('a'.repeat(30)).length, 24);
  assert.equal(usernameProblem('vini.fixa'), null);
  assert.match(usernameProblem('')!, /Escolha/);
  assert.match(usernameProblem('ab')!, /3/);
  assert.match(usernameProblem('Ab-c')!, /minúsculas/);
});

test('volta do Google com problema vira mensagem clara', () => {
  assert.match(googleReturnText({ error: 'access_denied' })!, /cancelou/);
  assert.match(googleReturnText({ error: 'please_restart_the_process' })!, /expirou/);
  assert.match(googleReturnText({ error: 'internal' })!, /não conseguiu/);
  assert.match(googleReturnText({ failedExchange: true })!, /não terminou/);
  assert.equal(googleReturnText({}), null);
});

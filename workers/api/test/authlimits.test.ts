import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FailureGate, RateLimiter } from '../src/limits.ts';
import { authKind, clientIp, emailFromBody } from '../src/authproxy.ts';

test('FailureGate bloqueia depois de errar demais e libera com o tempo', () => {
  const g = new FailureGate(3, 60_000, 900_000);
  const t = 1_000_000;
  g.fail('a', t); g.fail('a', t + 1);
  assert.equal(g.blockedFor('a', t + 2), 0);
  g.fail('a', t + 3);
  assert.ok(g.blockedFor('a', t + 4) > 800);
  assert.equal(g.blockedFor('b', t + 4), 0);
  assert.equal(g.blockedFor('a', t + 900_100), 0);
});

test('FailureGate: erros espaçados fora da janela não somam; acerto zera', () => {
  const g = new FailureGate(3, 60_000, 900_000);
  g.fail('a', 0); g.fail('a', 70_000); g.fail('a', 140_000);
  assert.equal(g.blockedFor('a', 140_001), 0);
  g.fail('a', 140_002); g.fail('a', 140_003);
  g.reset('a');
  g.fail('a', 140_004);
  assert.equal(g.blockedFor('a', 140_005), 0);
});

test('pedido de código por e-mail: 3 em 10 min', () => {
  const l = new RateLimiter(3, 600_000);
  assert.ok(l.allow('x@y.com', 0) && l.allow('x@y.com', 1) && l.allow('x@y.com', 2));
  assert.equal(l.allow('x@y.com', 3), false);
  assert.ok(l.allow('x@y.com', 600_010));
});

test('authKind separa envio de código, conferência e o resto', () => {
  assert.equal(authKind('POST', '/email-otp/send-verification-otp'), 'send');
  assert.equal(authKind('POST', '/sign-in/email-otp'), 'verify');
  assert.equal(authKind('GET', '/get-session'), 'other');
  assert.equal(authKind('POST', '/sign-out'), 'other');
  assert.equal(authKind('GET', '/sign-in/email-otp'), 'other');
});

test('clientIp usa x-forwarded-for (Vercel) antes do cf-connecting-ip', () => {
  assert.equal(clientIp(new Headers({ 'x-forwarded-for': '200.1.2.3, 76.76.21.21', 'cf-connecting-ip': '76.76.21.21' })), '200.1.2.3');
  assert.equal(clientIp(new Headers({ 'cf-connecting-ip': '9.9.9.9' })), '9.9.9.9');
  assert.equal(clientIp(new Headers()), 'sem-ip');
});

test('emailFromBody lê o e-mail em minúsculo e ignora lixo', () => {
  assert.equal(emailFromBody('{"email":" Ana@Exemplo.COM "}'), 'ana@exemplo.com');
  assert.equal(emailFromBody('{"email":5}'), null);
  assert.equal(emailFromBody('não é json'), null);
  assert.equal(emailFromBody(JSON.stringify({ email: 'a'.repeat(300) })), null);
});

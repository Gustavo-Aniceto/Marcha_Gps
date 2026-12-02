import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verificationProgress } from '../verification.ts';

const members = [
  { user_id: 'fund', status: 'verified' },
  { user_id: 'novo', status: 'pending' },
];

test('equipe só com o fundador: 1 confirmação basta, falta o check-in', () => {
  const p = verificationProgress('novo', 'fund', members, [{ member_id: 'novo', voucher_id: 'fund' }], []);
  assert.equal(p.needed, 1); assert.equal(p.have, 1); assert.equal(p.iVouched, true); assert.equal(p.checkedIn, false);
  assert.equal(p.missing, 'Falta o check-in no encontro (QR)');
});

test('equipe maior pede 2; confirmação de quem não é verificado não conta', () => {
  const ms = [...members, { user_id: 'b', status: 'verified' }, { user_id: 'c', status: 'pending' }];
  const p = verificationProgress('novo', 'b', ms, [{ member_id: 'novo', voucher_id: 'c' }, { member_id: 'novo', voucher_id: 'fund' }], ['novo']);
  assert.equal(p.needed, 2); assert.equal(p.have, 1); assert.equal(p.iVouched, false);
  assert.equal(p.missing, 'Falta 1 confirmação');
});

test('nada feito ainda', () => {
  const ms = [...members, { user_id: 'b', status: 'verified' }];
  assert.equal(verificationProgress('novo', 'b', ms, [], []).missing, 'Faltam 2 confirmações e falta o check-in no encontro (QR)');
});

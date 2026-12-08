import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodePortalGateToken,
  hashPassword,
  signPortalGateToken,
  signSessionToken,
  verifyPassword,
  verifyPortalGateToken,
  verifySessionToken,
} from './auth';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const stored = hashPassword('Autosmart#2026');
  assert.equal(stored.includes(':'), true);
  assert.notEqual(stored.includes('Autosmart#2026'), true);
  assert.equal(verifyPassword('Autosmart#2026', stored), true);
  assert.equal(verifyPassword('WrongPassword', stored), false);
});

test('HMAC session token signs and verifies payload and rejects tampered tokens', () => {
  const secret = 'test-secret-key-at-least-32-chars-long';
  const token = signSessionToken({ uid: 'usr-123', role: 'admin' }, secret, 3600);
  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.uid, 'usr-123');
  assert.equal(verified.role, 'admin');

  const tampered = `${token.slice(0, -4)}abcd`;
  assert.equal(verifySessionToken(tampered, secret), null);
  assert.equal(verifySessionToken(token, 'other-secret'), null);
});

test('HMAC portal-gate token verifies portal access and preserves optional gasToken', () => {
  const secret = 'test-secret-key-at-least-32-chars-long';
  const gateToken = signPortalGateToken(secret, 3600, 'gas-gate-xyz');
  assert.equal(verifyPortalGateToken(gateToken, secret), true);
  assert.equal(decodePortalGateToken(gateToken, secret)?.gasToken, 'gas-gate-xyz');
  assert.equal(verifyPortalGateToken(gateToken, 'other-secret'), false);
  assert.equal(verifyPortalGateToken(`${gateToken.slice(0, -4)}abcd`, secret), false);
  assert.equal(verifySessionToken(gateToken, secret), null);

  const expiredGateToken = signPortalGateToken(secret, -10);
  assert.equal(verifyPortalGateToken(expiredGateToken, secret), false);
});


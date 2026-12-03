import { decodeProtectedHeader, exportPKCS8, generateKeyPair, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';
import { createAppleClientSecret, MAX_CLIENT_SECRET_SECONDS } from './client-secret';

const NOW = new Date('2026-12-03T12:00:00Z');

async function setup() {
  const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
  return { privateKeyPem: await exportPKCS8(privateKey), publicKey };
}

describe('createAppleClientSecret', () => {
  it('Given the Apple key, then it signs an ES256 JWT with the claims Apple requires', async () => {
    const { privateKeyPem, publicKey } = await setup();

    const secret = await createAppleClientSecret({
      teamId: 'TEAM123456',
      keyId: 'KEY1234567',
      clientId: 'app.carlosribeiro.closetselect.dev',
      privateKeyPem,
      now: NOW,
    });

    expect(decodeProtectedHeader(secret)).toMatchObject({ alg: 'ES256', kid: 'KEY1234567' });
    const { payload } = await jwtVerify(secret, publicKey, { currentDate: NOW });
    expect(payload).toMatchObject({
      iss: 'TEAM123456',
      sub: 'app.carlosribeiro.closetselect.dev',
      aud: 'https://appleid.apple.com',
    });
  });

  it('Given no lifetime, then the secret expires in 5 minutes', async () => {
    const { privateKeyPem, publicKey } = await setup();

    const secret = await createAppleClientSecret({
      teamId: 'T', keyId: 'K', clientId: 'C', privateKeyPem, now: NOW,
    });

    const { payload } = await jwtVerify(secret, publicKey, { currentDate: NOW });
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(300);
  });

  it('Given a lifetime above Apple\'s 6-month limit, then it throws', async () => {
    const { privateKeyPem } = await setup();

    await expect(createAppleClientSecret({
      teamId: 'T', keyId: 'K', clientId: 'C', privateKeyPem, now: NOW, lifetimeSeconds: MAX_CLIENT_SECRET_SECONDS + 1,
    })).rejects.toThrow(/lifetime/i);
  });
});

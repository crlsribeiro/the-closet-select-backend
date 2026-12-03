import { createHash } from 'node:crypto';
import { generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { AppleTokenError, verifyAppleIdentityToken } from './verify-identity-token';

const AUDIENCE = 'app.carlosribeiro.closetselect.dev';
const RAW_NONCE = 'raw-nonce-123';
const HASHED_NONCE = createHash('sha256').update(RAW_NONCE).digest('hex');
const NOW = new Date('2026-12-03T12:00:00Z');

let privateKey: CryptoKey;
let publicKey: CryptoKey;

beforeAll(async () => {
  ({ privateKey, publicKey } = await generateKeyPair('RS256'));
});

async function appleToken(overrides: Record<string, unknown> = {}, expiresIn = '10m'): Promise<string> {
  return new SignJWT({ nonce: HASHED_NONCE, email: 'gertrude@privaterelay.appleid.com', ...overrides })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer((overrides.iss as string | undefined) ?? 'https://appleid.apple.com')
    .setAudience((overrides.aud as string | undefined) ?? AUDIENCE)
    .setSubject('001234.apple-user-id.5678')
    .setIssuedAt(Math.floor(NOW.getTime() / 1000))
    .setExpirationTime(expiresIn === 'expired' ? Math.floor(NOW.getTime() / 1000) - 60 : Math.floor(NOW.getTime() / 1000) + 600)
    .sign(privateKey);
}

function verify(token: string, rawNonce = RAW_NONCE) {
  return verifyAppleIdentityToken(token, { audience: AUDIENCE, rawNonce, key: publicKey, currentDate: NOW });
}

describe('verifyAppleIdentityToken', () => {
  it('Given a valid Apple token, then it returns the Apple user id and e-mail', async () => {
    const result = await verify(await appleToken());

    expect(result).toEqual({ appleUserId: '001234.apple-user-id.5678', email: 'gertrude@privaterelay.appleid.com' });
  });

  it('Given a token from another issuer, then it is rejected', async () => {
    await expect(verify(await appleToken({ iss: 'https://evil.example.com' }))).rejects.toThrow(AppleTokenError);
  });

  it('Given a token for another app, then it is rejected', async () => {
    await expect(verify(await appleToken({ aud: 'com.other.app' }))).rejects.toThrow(AppleTokenError);
  });

  it('Given an expired token, then it is rejected', async () => {
    await expect(verify(await appleToken({}, 'expired'))).rejects.toThrow(AppleTokenError);
  });

  it('Given a different nonce, then it is rejected (replay protection)', async () => {
    await expect(verify(await appleToken(), 'another-nonce')).rejects.toThrow(/nonce/i);
  });

  it('Given a token without a nonce, then it is rejected', async () => {
    await expect(verify(await appleToken({ nonce: undefined }))).rejects.toThrow(/nonce/i);
  });

  it('Given a token signed with another key, then it is rejected', async () => {
    const { privateKey: otherKey } = await generateKeyPair('RS256');
    const forged = await new SignJWT({ nonce: HASHED_NONCE })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://appleid.apple.com')
      .setAudience(AUDIENCE)
      .setSubject('attacker')
      .setExpirationTime(Math.floor(NOW.getTime() / 1000) + 600)
      .sign(otherKey);

    await expect(verify(forged)).rejects.toThrow(AppleTokenError);
  });
});

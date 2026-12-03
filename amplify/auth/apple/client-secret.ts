import { importPKCS8, SignJWT } from 'jose';
import { APPLE_ISSUER } from './verify-identity-token';

/** Apple rejects client secrets that live longer than 6 months. */
export const MAX_CLIENT_SECRET_SECONDS = 15_777_000;

export interface ClientSecretInput {
  teamId: string;
  keyId: string;
  /** The app's bundle identifier. */
  clientId: string;
  /** The "Sign in with Apple" private key (.p8), PEM encoded. Read from a secret, never from code. */
  privateKeyPem: string;
  now?: Date;
  lifetimeSeconds?: number;
}

/**
 * Builds the short-lived client secret Apple requires to exchange an authorization code
 * for a refresh token and to revoke tokens on account deletion (App Store guideline 5.1.1(v)).
 */
export async function createAppleClientSecret(input: ClientSecretInput): Promise<string> {
  const lifetime = input.lifetimeSeconds ?? 300;
  if (lifetime <= 0 || lifetime > MAX_CLIENT_SECRET_SECONDS) {
    throw new RangeError(`Client secret lifetime must be between 1 and ${MAX_CLIENT_SECRET_SECONDS} seconds`);
  }
  const issuedAt = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const key = await importPKCS8(input.privateKeyPem, 'ES256');

  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: input.keyId })
    .setIssuer(input.teamId)
    .setSubject(input.clientId)
    .setAudience(APPLE_ISSUER)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + lifetime)
    .sign(key);
}

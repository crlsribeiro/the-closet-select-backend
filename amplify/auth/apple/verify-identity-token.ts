import { createHash } from 'node:crypto';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

export const APPLE_ISSUER = 'https://appleid.apple.com';

/** Apple's public keys, fetched and cached by jose. */
export const appleKeys: JWTVerifyGetKey = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

export class AppleTokenError extends Error {
  override name = 'AppleTokenError';
}

export interface VerifyOptions {
  /** The app bundle identifier(s) accepted as the token audience (Sign in with Apple client id). */
  audience: string | string[];
  /** The raw nonce the app generated; the token carries its SHA-256 hash. */
  rawNonce: string;
  /** Verification key. Defaults to Apple's published keys. */
  key?: JWTVerifyGetKey | CryptoKey;
  /** Clock override for tests. */
  currentDate?: Date;
}

export interface AppleIdentity {
  appleUserId: string;
  email: string | undefined;
}

/**
 * Verifies an identity token from the native "Sign in with Apple" button:
 * signature (Apple keys), issuer, audience (our bundle id), expiry and nonce (replay protection).
 */
export async function verifyAppleIdentityToken(token: string, options: VerifyOptions): Promise<AppleIdentity> {
  const key = options.key ?? appleKeys;
  let payload;
  try {
    ({ payload } = await jwtVerify(token, key as JWTVerifyGetKey, {
      issuer: APPLE_ISSUER,
      audience: options.audience,
      algorithms: ['RS256'],
      currentDate: options.currentDate,
    }));
  } catch (error) {
    if (error instanceof errors.JOSEError) {
      throw new AppleTokenError(`Invalid Apple identity token: ${error.code}`);
    }
    throw error;
  }

  const expectedNonce = createHash('sha256').update(options.rawNonce).digest('hex');
  if (typeof payload.nonce !== 'string' || payload.nonce !== expectedNonce) {
    throw new AppleTokenError('Invalid Apple identity token: nonce does not match');
  }
  if (!payload.sub) {
    throw new AppleTokenError('Invalid Apple identity token: missing subject');
  }

  return {
    appleUserId: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
  };
}

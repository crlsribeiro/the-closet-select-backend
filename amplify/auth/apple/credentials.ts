/** Where Apple refresh tokens are kept, one per user. Never exposed through the public API. */
export interface AppleCredentialStore {
  save(userId: string, refreshToken: string): Promise<void>;
  find(userId: string): Promise<string | undefined>;
  remove(userId: string): Promise<void>;
}

/** At sign-in: exchange the one-time authorization code and keep the refresh token for later revocation. */
export async function linkAppleAccount(input: {
  userId: string;
  authorizationCode: string;
  exchange: (code: string) => Promise<{ refreshToken: string }>;
  store: AppleCredentialStore;
}): Promise<void> {
  const { refreshToken } = await input.exchange(input.authorizationCode);
  await input.store.save(input.userId, refreshToken);
}

/**
 * At account deletion: revoke at Apple first, then forget the token.
 * If Apple fails, the token is kept so the deletion can be retried.
 * Users without a stored token (e.g. e-mail accounts) are simply reported as such.
 */
export async function revokeAppleAccount(input: {
  userId: string;
  revoke: (refreshToken: string) => Promise<void>;
  store: AppleCredentialStore;
}): Promise<'revoked' | 'no-credential'> {
  const refreshToken = await input.store.find(input.userId);
  if (!refreshToken) {
    return 'no-credential';
  }
  await input.revoke(refreshToken);
  await input.store.remove(input.userId);
  return 'revoked';
}

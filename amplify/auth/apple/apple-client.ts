/**
 * Minimal client for the Sign in with Apple REST API.
 * Used to keep a refresh token at sign-in and to revoke it on account deletion
 * (App Store guideline 5.1.1(v), Apple TN3194).
 */
export const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
export const APPLE_REVOKE_URL = 'https://appleid.apple.com/auth/revoke';

export class AppleApiError extends Error {
  override name = 'AppleApiError';

  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export interface AppleClientConfig {
  /** The app bundle identifier used at sign-in. */
  clientId: string;
  /** Returns a fresh client secret (see createAppleClientSecret). */
  clientSecret: () => Promise<string>;
  fetch?: typeof fetch;
}

async function post(url: string, form: Record<string, string>, config: AppleClientConfig): Promise<Response> {
  const fetchImpl = config.fetch ?? fetch;
  return fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: await config.clientSecret(),
      ...form,
    }),
  });
}

/** Exchanges the one-time authorization code from the app for Apple's refresh token. */
export async function exchangeAuthorizationCode(
  code: string,
  config: AppleClientConfig,
): Promise<{ refreshToken: string }> {
  const response = await post(APPLE_TOKEN_URL, { code, grant_type: 'authorization_code' }, config);
  // Error bodies are never included in messages: they may contain sensitive details.
  if (!response.ok) {
    throw new AppleApiError(`Apple token exchange failed with status ${response.status}`, response.status);
  }
  const body = (await response.json()) as { refresh_token?: unknown };
  if (typeof body.refresh_token !== 'string' || !body.refresh_token) {
    throw new AppleApiError('Apple token response has no refresh token', response.status);
  }
  return { refreshToken: body.refresh_token };
}

/** Revokes Apple's refresh token, invalidating the user's Sign in with Apple session for this app. */
export async function revokeRefreshToken(refreshToken: string, config: AppleClientConfig): Promise<void> {
  const response = await post(APPLE_REVOKE_URL, { token: refreshToken, token_type_hint: 'refresh_token' }, config);
  if (!response.ok) {
    throw new AppleApiError(`Apple token revocation failed with status ${response.status}`, response.status);
  }
}

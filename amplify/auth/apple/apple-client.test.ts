import { describe, expect, it, vi } from 'vitest';
import {
  APPLE_REVOKE_URL,
  APPLE_TOKEN_URL,
  AppleApiError,
  exchangeAuthorizationCode,
  revokeRefreshToken,
} from './apple-client';

function fakeFetch(status: number, body: unknown = {}) {
  return vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

const config = (fetchImpl: typeof fetch) => ({
  clientId: 'app.carlosribeiro.closetselect.dev',
  clientSecret: () => Promise.resolve('signed-client-secret'),
  fetch: fetchImpl,
});

function sentForm(fetchMock: ReturnType<typeof fakeFetch>): URLSearchParams {
  const init = fetchMock.mock.calls[0]?.[1];
  return new URLSearchParams(String(init?.body));
}

describe('exchangeAuthorizationCode', () => {
  it('Given a valid code, then it posts the form Apple expects and returns the refresh token', async () => {
    const fetchMock = fakeFetch(200, { refresh_token: 'apple-refresh', access_token: 'x', id_token: 'y' });

    const result = await exchangeAuthorizationCode('auth-code', config(fetchMock));

    expect(result).toEqual({ refreshToken: 'apple-refresh' });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(APPLE_TOKEN_URL);
    expect(Object.fromEntries(sentForm(fetchMock))).toEqual({
      client_id: 'app.carlosribeiro.closetselect.dev',
      client_secret: 'signed-client-secret',
      code: 'auth-code',
      grant_type: 'authorization_code',
    });
  });

  it('Given Apple rejects the code, then it throws without leaking the response body', async () => {
    const fetchMock = fakeFetch(400, { error: 'invalid_grant', secret_detail: 'do-not-log' });

    const error = await exchangeAuthorizationCode('used-code', config(fetchMock)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AppleApiError);
    expect((error as AppleApiError).status).toBe(400);
    expect(String(error)).not.toContain('do-not-log');
  });

  it('Given a response without a refresh token, then it throws', async () => {
    await expect(exchangeAuthorizationCode('code', config(fakeFetch(200, { access_token: 'x' }))))
      .rejects.toThrow(AppleApiError);
  });
});

describe('revokeRefreshToken', () => {
  it('Given a refresh token, then it calls Apple revoke with the refresh token hint', async () => {
    const fetchMock = fakeFetch(200);

    await revokeRefreshToken('apple-refresh', config(fetchMock));

    expect(fetchMock.mock.calls[0]?.[0]).toBe(APPLE_REVOKE_URL);
    expect(Object.fromEntries(sentForm(fetchMock))).toEqual({
      client_id: 'app.carlosribeiro.closetselect.dev',
      client_secret: 'signed-client-secret',
      token: 'apple-refresh',
      token_type_hint: 'refresh_token',
    });
  });

  it('Given Apple returns an error, then it throws so the deletion can be retried', async () => {
    await expect(revokeRefreshToken('apple-refresh', config(fakeFetch(503)))).rejects.toThrow(AppleApiError);
  });
});

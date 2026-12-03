import { describe, expect, it, vi } from 'vitest';
import { type AppleCredentialStore, linkAppleAccount, revokeAppleAccount } from './credentials';

function memoryStore(initial: Record<string, string> = {}): AppleCredentialStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    save: vi.fn((userId: string, token: string) => { data.set(userId, token); return Promise.resolve(); }),
    find: vi.fn((userId: string) => Promise.resolve(data.get(userId))),
    remove: vi.fn((userId: string) => { data.delete(userId); return Promise.resolve(); }),
  };
}

const contents = (store: { data: Map<string, string> }) => Object.fromEntries(store.data);

describe('linkAppleAccount', () => {
  it('Given an authorization code, then it stores the refresh token for the user', async () => {
    const store = memoryStore();
    const exchange = vi.fn().mockResolvedValue({ refreshToken: 'apple-refresh' });

    await linkAppleAccount({ userId: 'user-1', authorizationCode: 'code', exchange, store });

    expect(exchange).toHaveBeenCalledWith('code');
    expect(contents(store)).toEqual({ 'user-1': 'apple-refresh' });
  });

  it('Given the exchange fails, then nothing is stored', async () => {
    const store = memoryStore();
    const exchange = vi.fn().mockRejectedValue(new Error('invalid_grant'));

    await expect(linkAppleAccount({ userId: 'user-1', authorizationCode: 'code', exchange, store })).rejects.toThrow();
    expect(contents(store)).toEqual({});
  });
});

describe('revokeAppleAccount', () => {
  it('Given a stored token, then it revokes it at Apple and only then forgets it', async () => {
    const store = memoryStore({ 'user-1': 'apple-refresh' });
    const calls: string[] = [];
    const revoke = vi.fn(() => { calls.push('revoke'); return Promise.resolve(); });
    vi.mocked(store.remove).mockImplementation((userId: string) => {
      calls.push('remove');
      store.data.delete(userId);
      return Promise.resolve();
    });

    await expect(revokeAppleAccount({ userId: 'user-1', revoke, store })).resolves.toBe('revoked');
    expect(revoke).toHaveBeenCalledWith('apple-refresh');
    expect(calls).toEqual(['revoke', 'remove']);
  });

  it('Given Apple revoke fails, then the token is kept so deletion can be retried', async () => {
    const store = memoryStore({ 'user-1': 'apple-refresh' });
    const revoke = vi.fn().mockRejectedValue(new Error('503'));

    await expect(revokeAppleAccount({ userId: 'user-1', revoke, store })).rejects.toThrow('503');
    expect(contents(store)).toEqual({ 'user-1': 'apple-refresh' });
  });

  it('Given no stored token (e.g. e-mail account), then nothing is revoked and deletion can continue', async () => {
    const store = memoryStore();
    const revoke = vi.fn();

    await expect(revokeAppleAccount({ userId: 'user-1', revoke, store })).resolves.toBe('no-credential');
    expect(revoke).not.toHaveBeenCalled();
  });
});

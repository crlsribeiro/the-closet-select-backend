import { describe, expect, it, vi } from 'vitest';
import {
  type ChallengeSession,
  appleClientIds,
  decideAuthChallenge,
  MAX_ATTEMPTS,
  validateAppleSignUp,
  verifyChallengeAnswer,
} from './custom-auth';
import { AppleTokenError } from './verify-identity-token';

const answer = (value: unknown) => JSON.stringify(value);
const validAnswer = answer({ identityToken: 'token', rawNonce: 'nonce' });
const appleUser = { appleUserId: 'apple-123', email: 'gertrude@privaterelay.appleid.com' };

describe('decideAuthChallenge', () => {
  it('Given a new sign-in, then it asks for the Apple custom challenge', () => {
    expect(decideAuthChallenge([])).toEqual({ issueTokens: false, failAuthentication: false, challengeName: 'CUSTOM_CHALLENGE' });
  });

  it('Given the last challenge was answered correctly, then it issues tokens', () => {
    const session: ChallengeSession[] = [{ challengeName: 'CUSTOM_CHALLENGE', challengeResult: true }];

    expect(decideAuthChallenge(session)).toEqual({ issueTokens: true, failAuthentication: false });
  });

  it('Given a wrong answer below the limit, then it asks again', () => {
    const session: ChallengeSession[] = [{ challengeName: 'CUSTOM_CHALLENGE', challengeResult: false }];

    expect(decideAuthChallenge(session).challengeName).toBe('CUSTOM_CHALLENGE');
  });

  it('Given too many wrong answers, then authentication fails', () => {
    const session = Array.from({ length: MAX_ATTEMPTS }, () => ({ challengeName: 'CUSTOM_CHALLENGE', challengeResult: false }));

    expect(decideAuthChallenge(session)).toEqual({ issueTokens: false, failAuthentication: true });
  });

  it('Given a non-custom challenge (e.g. password), then authentication fails', () => {
    expect(decideAuthChallenge([{ challengeName: 'PASSWORD_VERIFIER', challengeResult: true }]).failAuthentication).toBe(true);
  });
});

describe('verifyChallengeAnswer', () => {
  it('Given a valid token for the same Apple user, then the answer is correct', async () => {
    const verify = vi.fn().mockResolvedValue(appleUser);

    await expect(verifyChallengeAnswer({ answer: validAnswer, expectedAppleUserId: 'apple-123', verify })).resolves.toBe(true);
    expect(verify).toHaveBeenCalledWith('token', 'nonce');
  });

  it('Given a valid token for another Apple user, then the answer is wrong', async () => {
    const verify = vi.fn().mockResolvedValue({ ...appleUser, appleUserId: 'someone-else' });

    await expect(verifyChallengeAnswer({ answer: validAnswer, expectedAppleUserId: 'apple-123', verify })).resolves.toBe(false);
  });

  it('Given an invalid Apple token, then the answer is wrong', async () => {
    const verify = vi.fn().mockRejectedValue(new AppleTokenError('expired'));

    await expect(verifyChallengeAnswer({ answer: validAnswer, expectedAppleUserId: 'apple-123', verify })).resolves.toBe(false);
  });

  it.each([['not json'], [answer({ identityToken: 'only token' })], [answer({ rawNonce: 'only nonce' })]])(
    'Given a malformed answer %s, then the answer is wrong without calling Apple',
    async (malformed) => {
      const verify = vi.fn();

      await expect(verifyChallengeAnswer({ answer: malformed, expectedAppleUserId: 'apple-123', verify })).resolves.toBe(false);
      expect(verify).not.toHaveBeenCalled();
    },
  );

  it('Given a user without a linked Apple id, then the answer is wrong', async () => {
    const verify = vi.fn().mockResolvedValue(appleUser);

    await expect(verifyChallengeAnswer({ answer: validAnswer, expectedAppleUserId: undefined, verify })).resolves.toBe(false);
  });

  it('Given an unexpected error (e.g. Apple keys unreachable), then it is rethrown', async () => {
    const verify = vi.fn().mockRejectedValue(new Error('network down'));

    await expect(verifyChallengeAnswer({ answer: validAnswer, expectedAppleUserId: 'apple-123', verify })).rejects.toThrow('network down');
  });
});

describe('validateAppleSignUp', () => {
  const input = {
    validationData: { appleIdentityToken: 'token', appleRawNonce: 'nonce' },
    userAttributes: { email: appleUser.email, 'custom:apple_user_id': 'apple-123' },
  };

  it('Given a valid Apple token matching the new user, then the user is confirmed with a verified e-mail', async () => {
    const verify = vi.fn().mockResolvedValue(appleUser);

    await expect(validateAppleSignUp({ ...input, verify })).resolves.toEqual({ autoConfirmUser: true, autoVerifyEmail: true });
  });

  it('Given an e-mail different from the Apple token, then sign-up is rejected', async () => {
    const verify = vi.fn().mockResolvedValue({ ...appleUser, email: 'other@example.com' });

    await expect(validateAppleSignUp({ ...input, verify })).rejects.toThrow(/does not match/);
  });

  it('Given an Apple user id different from the token, then sign-up is rejected', async () => {
    const verify = vi.fn().mockResolvedValue({ ...appleUser, appleUserId: 'someone-else' });

    await expect(validateAppleSignUp({ ...input, verify })).rejects.toThrow(/does not match/);
  });

  it('Given a regular e-mail sign-up (no Apple data), then it is left untouched', async () => {
    const verify = vi.fn();

    await expect(validateAppleSignUp({ validationData: {}, userAttributes: { email: 'a@b.com' }, verify }))
      .resolves.toEqual({ autoConfirmUser: false, autoVerifyEmail: false });
    expect(verify).not.toHaveBeenCalled();
  });
});

describe('appleClientIds', () => {
  it('Given a comma-separated list, then it returns the trimmed bundle ids', () => {
    expect(appleClientIds({ APPLE_CLIENT_IDS: 'a.dev, a.qa ,a' })).toEqual(['a.dev', 'a.qa', 'a']);
  });

  it('Given no configuration, then it throws', () => {
    expect(() => appleClientIds({})).toThrow(/APPLE_CLIENT_IDS/);
  });
});

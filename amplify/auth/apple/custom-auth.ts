import { type AppleIdentity, AppleTokenError } from './verify-identity-token';

/** Wrong answers allowed before Cognito fails the sign-in. */
export const MAX_ATTEMPTS = 3;
export const APPLE_USER_ID_ATTRIBUTE = 'custom:apple_user_id';

export interface ChallengeSession {
  challengeName: string;
  challengeResult: boolean;
}

export interface ChallengeDecision {
  issueTokens: boolean;
  failAuthentication: boolean;
  challengeName?: 'CUSTOM_CHALLENGE';
}

export type AppleVerifier = (identityToken: string, rawNonce: string) => Promise<AppleIdentity>;

/** DefineAuthChallenge: only our Apple custom challenge can lead to tokens. */
export function decideAuthChallenge(session: readonly ChallengeSession[]): ChallengeDecision {
  if (session.some((step) => step.challengeName !== 'CUSTOM_CHALLENGE')) {
    return { issueTokens: false, failAuthentication: true };
  }
  if (session.at(-1)?.challengeResult === true) {
    return { issueTokens: true, failAuthentication: false };
  }
  if (session.length >= MAX_ATTEMPTS) {
    return { issueTokens: false, failAuthentication: true };
  }
  return { issueTokens: false, failAuthentication: false, challengeName: 'CUSTOM_CHALLENGE' };
}

function parseAnswer(answer: string): { identityToken: string; rawNonce: string } | undefined {
  try {
    const value: unknown = JSON.parse(answer);
    if (typeof value !== 'object' || value === null) {
      return undefined;
    }
    const { identityToken, rawNonce } = value as Record<string, unknown>;
    if (typeof identityToken === 'string' && identityToken && typeof rawNonce === 'string' && rawNonce) {
      return { identityToken, rawNonce };
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** VerifyAuthChallengeResponse: the answer is the Apple identity token of the same Apple user. */
export async function verifyChallengeAnswer(input: {
  answer: string;
  expectedAppleUserId: string | undefined;
  verify: AppleVerifier;
}): Promise<boolean> {
  const parsed = parseAnswer(input.answer);
  if (!parsed || !input.expectedAppleUserId) {
    return false;
  }
  try {
    const identity = await input.verify(parsed.identityToken, parsed.rawNonce);
    return identity.appleUserId === input.expectedAppleUserId;
  } catch (error) {
    if (error instanceof AppleTokenError) {
      return false;
    }
    throw error;
  }
}

/**
 * PreSignUp: an Apple sign-up is confirmed automatically only when its Apple token
 * matches the e-mail and Apple user id being registered. Regular e-mail sign-ups are untouched.
 */
export async function validateAppleSignUp(input: {
  validationData: Record<string, string>;
  userAttributes: Record<string, string>;
  verify: AppleVerifier;
}): Promise<{ autoConfirmUser: boolean; autoVerifyEmail: boolean }> {
  const token = input.validationData.appleIdentityToken;
  const rawNonce = input.validationData.appleRawNonce;
  if (!token && !rawNonce) {
    return { autoConfirmUser: false, autoVerifyEmail: false };
  }
  if (!token || !rawNonce) {
    throw new Error('Incomplete Apple sign-up data');
  }

  const identity = await input.verify(token, rawNonce);
  const sameUser = identity.appleUserId === input.userAttributes[APPLE_USER_ID_ATTRIBUTE];
  const sameEmail = identity.email?.toLowerCase() === input.userAttributes.email?.toLowerCase();
  if (!sameUser || !sameEmail) {
    throw new Error('Apple identity does not match the sign-up data');
  }
  return { autoConfirmUser: true, autoVerifyEmail: true };
}

/** Bundle ids of the Dev, QA and Prod apps (non-secret), from the function environment. */
export function appleClientIds(env: Record<string, string | undefined> = process.env): string[] {
  const ids = (env.APPLE_CLIENT_IDS ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0) {
    throw new Error('APPLE_CLIENT_IDS is not configured');
  }
  return ids;
}

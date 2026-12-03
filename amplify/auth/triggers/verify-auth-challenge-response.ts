import type { VerifyAuthChallengeResponseTriggerHandler } from 'aws-lambda';
import { APPLE_USER_ID_ATTRIBUTE, appleClientIds, verifyChallengeAnswer } from '../apple/custom-auth';
import { verifyAppleIdentityToken } from '../apple/verify-identity-token';

export const handler: VerifyAuthChallengeResponseTriggerHandler = async (event) => {
  event.response.answerCorrect = await verifyChallengeAnswer({
    answer: event.request.challengeAnswer,
    expectedAppleUserId: event.request.userAttributes[APPLE_USER_ID_ATTRIBUTE],
    verify: (identityToken, rawNonce) =>
      verifyAppleIdentityToken(identityToken, { audience: appleClientIds(), rawNonce }),
  });
  return event;
};

import type { PreSignUpTriggerHandler } from 'aws-lambda';
import { appleClientIds, validateAppleSignUp } from '../apple/custom-auth';
import { verifyAppleIdentityToken } from '../apple/verify-identity-token';

export const handler: PreSignUpTriggerHandler = async (event) => {
  const result = await validateAppleSignUp({
    validationData: event.request.validationData ?? {},
    userAttributes: event.request.userAttributes,
    verify: (identityToken, rawNonce) =>
      verifyAppleIdentityToken(identityToken, { audience: appleClientIds(), rawNonce }),
  });
  event.response.autoConfirmUser = result.autoConfirmUser;
  event.response.autoVerifyEmail = result.autoVerifyEmail;
  return event;
};

import { defineAuth } from '@aws-amplify/backend';
import {
  createAuthChallenge,
  defineAuthChallenge,
  preSignUp,
  verifyAuthChallengeResponse,
} from './triggers/resource';

/**
 * Cognito user pool.
 * - E-mail and password sign-in.
 * - Native Sign in with Apple through a custom auth challenge (iOS spike 0001):
 *   the Apple identity token is verified by `verify-auth-challenge-response`.
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  userAttributes: {
    'custom:apple_user_id': {
      dataType: 'String',
      mutable: false,
    },
  },
  triggers: {
    defineAuthChallenge,
    createAuthChallenge,
    verifyAuthChallengeResponse,
    preSignUp,
  },
});

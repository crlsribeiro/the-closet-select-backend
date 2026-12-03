import { defineFunction } from '@aws-amplify/backend';

/** Bundle ids of the Dev, QA and Prod apps (Sign in with Apple audiences). Not secret. */
const environment = {
  APPLE_CLIENT_IDS: [
    'app.carlosribeiro.closetselect.dev',
    'app.carlosribeiro.closetselect.qa',
    'app.carlosribeiro.closetselect',
  ].join(','),
};

export const defineAuthChallenge = defineFunction({
  name: 'define-auth-challenge',
  entry: './define-auth-challenge.ts',
});

export const createAuthChallenge = defineFunction({
  name: 'create-auth-challenge',
  entry: './create-auth-challenge.ts',
});

export const verifyAuthChallengeResponse = defineFunction({
  name: 'verify-auth-challenge-response',
  entry: './verify-auth-challenge-response.ts',
  environment,
});

export const preSignUp = defineFunction({
  name: 'pre-sign-up',
  entry: './pre-sign-up.ts',
  environment,
});

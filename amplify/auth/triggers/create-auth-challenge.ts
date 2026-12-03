import type { CreateAuthChallengeTriggerHandler } from 'aws-lambda';

/** The app answers this challenge with the Apple identity token and the raw nonce. */
export const handler: CreateAuthChallengeTriggerHandler = async (event) => {
  event.response.publicChallengeParameters = { provider: 'apple' };
  event.response.privateChallengeParameters = { provider: 'apple' };
  event.response.challengeMetadata = 'APPLE_IDENTITY_TOKEN';
  return event;
};

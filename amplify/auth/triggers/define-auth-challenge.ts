import type { DefineAuthChallengeTriggerHandler } from 'aws-lambda';
import { decideAuthChallenge } from '../apple/custom-auth';

export const handler: DefineAuthChallengeTriggerHandler = async (event) => {
  const decision = decideAuthChallenge(event.request.session);
  event.response.issueTokens = decision.issueTokens;
  event.response.failAuthentication = decision.failAuthentication;
  if (decision.challengeName) {
    event.response.challengeName = decision.challengeName;
  }
  return event;
};

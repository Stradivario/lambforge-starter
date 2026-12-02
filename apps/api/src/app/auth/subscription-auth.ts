import { firstValueFrom } from 'rxjs';

import {
  GraphqlContext,
  SUBSCRIPTION_AUTH,
  SubscriptionAuthentication,
} from '@app/app.context';

import { buildContext } from './auth-context';

/**
 * Who a WebSocket is. The client sends `{ authorization: 'Bearer <token>' }`
 * as its connection params (`@rxdi/graphql-client` does, from the last HTTP
 * request's headers); the answer becomes the `context` of every subscription
 * on that socket - once per socket, not per event.
 *
 * A socket NEVER comes through the gateway, so the token is always verified
 * here, whatever the mode: the `user` header rule does not apply. No / an
 * invalid token = GUEST, and the subscription itself refuses a guest.
 */
export const subscriptionAuth: SubscriptionAuthentication = {
  onSubConnection(connectionParams): Promise<GraphqlContext> {
    const authorization = String(
      connectionParams?.['authorization'] ??
        connectionParams?.['Authorization'] ??
        '',
    );
    const lang = String(connectionParams?.['x-lang'] ?? '');
    // The subscription server's hook is typed to return a Promise.
    return firstValueFrom(
      buildContext({ authorization, 'x-lang': lang }, { socket: true }),
    );
  },
};

export const subscriptionAuthProvider = {
  provide: SUBSCRIPTION_AUTH,
  useValue: subscriptionAuth,
};

/* The Lambforge runtime applies this export to its own server (graphql
   path, pub/sub, CORS); locally the same object goes to
   CoreModule.forRoot() in app.module.ts. */
import { PubSubProtocol } from '@rxdi/graphql-pubsub';
import { ENVIRONMENT, SUBSCRIPTION_AUTH } from '@starter/server';

export const LambforgeConfig = {
  graphql: {
    path: ENVIRONMENT.GRAPHQL_API_ENDPOINT,
    // The subscriptions lambda serves WebSockets only.
    skipRouteRegistration: ENVIRONMENT.SUBSCRIPTIONS_ONLY,
  },
  pubsub: {
    // NATS carries every published event to whichever pod holds the
    // subscriber's socket; `memory` (PubSubProtocol.DEFAULT) reaches only
    // sockets of the same process (specs, e2e, a single local process).
    protocol:
      ENVIRONMENT.PUBSUB === 'nats'
        ? PubSubProtocol.NATS
        : PubSubProtocol.DEFAULT,
    path: '/subscriptions',
    // Who a new socket is (resolved from the container by its token).
    authentication: SUBSCRIPTION_AUTH as never,
  },
  server: {
    hapi: {
      port: ENVIRONMENT.GRAPHQL_API_PORT,
      routes: {
        cors: {
          // Browsers call the gateway, never this (private) lambda; `*` here
          // serves local development.
          origin: ['*'],
          additionalHeaders: [
            'Host',
            'User-Agent',
            'Accept',
            'Accept-Language',
            'Accept-Encoding',
            'Access-Control-Request-Method',
            'Access-Control-Allow-Origin',
            'Access-Control-Request-Headers',
            'Origin',
            'Connection',
            'Pragma',
            'Cache-Control',
            'authorization',
            // what the web app and the scheduler send (auth-context.ts):
            // a header missing here fails the browser's preflight, and
            // then EVERY request of the page - the user looks signed out
            'x-lang',
            'x-service-key',
            'x-lambforge-via',
          ],
        },
      },
    },
  },
};

/* The Lambforge runtime applies this export to its own server (graphql
   path, pub/sub, CORS); locally the same object goes to
   CoreModule.forRoot() in app.module.ts. */
import { PubSubProtocol } from '@rxdi/graphql-pubsub';
import { ENVIRONMENT } from '@starter/server';

export const LambforgeConfig = {
  graphql: {
    path: ENVIRONMENT.GRAPHQL_API_ENDPOINT,
  },
  pubsub: {
    // PUBLISH only (as graphql-server-lambdas): this app has no
    // subscriptions - its events go over NATS to apps/subscriptions, the one
    // public WebSocket lambda, which delivers them. (The framework still
    // attaches its socket server to every app; here it serves an empty
    // Subscription type on a private lambda.)
    protocol:
      ENVIRONMENT.PUBSUB === 'nats'
        ? PubSubProtocol.NATS
        : PubSubProtocol.DEFAULT,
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

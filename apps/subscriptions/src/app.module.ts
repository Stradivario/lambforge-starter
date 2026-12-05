import { CoreModule, HealthModule, Module } from '@gapi/core';
import { NatsClientService, NatsModule } from '@rxdi/nats';
import { authProviders, ENVIRONMENT } from '@starter/server';

import { LambforgeConfig } from './config';
import { SubscriptionsModule } from './subscriptions';

/**
 * Lambda `subscriptions`: the one public WebSocket server. No database -
 * a socket proves who it is with its Firebase token, the events come over
 * NATS from the apps that publish them.
 */
@Module({
  imports: [
    // NATS first: CoreModule's pub/sub is built on its client. With
    // `startupTimeout` the app does not start without NATS.
    ...(ENVIRONMENT.PUBSUB === 'nats'
      ? [
          NatsModule.forRoot({
            name: ENVIRONMENT.NATS_SERVER_NAME,
            servers: [ENVIRONMENT.NATS_SERVER_URI],
            logging: ENVIRONMENT.NATS_SERVER_LOGGING,
            startupTimeout: ENVIRONMENT.NATS_STARTUP_TIMEOUT_MS,
          }),
        ]
      : []),
    CoreModule.forRoot(LambforgeConfig),
    // liveness: without NATS no event is delivered
    HealthModule.forRoot(
      ENVIRONMENT.PUBSUB === 'nats'
        ? [
            {
              name: 'nats',
              liveness: true,
              deps: [NatsClientService],
              check: (nats: NatsClientService) => {
                const client = nats.getClient();
                if (!nats.isReady() || !client) {
                  throw new Error('NATS not connected');
                }
                return client.flush();
              },
            },
          ]
        : [],
    ),
    SubscriptionsModule,
  ],
  // Who the socket is (SUBSCRIPTION_AUTH) and the refusal of anything but
  // subscriptions (RESOLVER_HOOK).
  providers: [...authProviders],
})
export class AppModule {}

import { CoreModule, HealthModule, Module } from '@gapi/core';
import { AltairModule } from '@rxdi/altair';
import { NatsClientService, NatsModule } from '@rxdi/nats';
import {
  authProviders,
  ChangesModule,
  Database,
  DatabaseModule,
  ENVIRONMENT,
  isDevelopment,
  NotifierModule,
} from '@starter/server';
import type { Db } from 'mongodb';

import { LambforgeConfig } from './config';
import { NotificationsModule } from './notifications';

/** Lambda `notifications`: the GraphQL core, its connections and the layers, then its own domain. */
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
    // External connections are modules: no connection = the app does not
    // start (docs/features/connection-modules.md).
    DatabaseModule.forRoot({
      uri: ENVIRONMENT.MONGO_URI,
      persistence: ENVIRONMENT.PERSISTENCE,
    }),
    // GraphQL playground at /altair - development only.
    ...(isDevelopment() ? [AltairModule.forRoot()] : []),
    // Lambforge health checks: readiness = the database answers.
    HealthModule.forRoot([
      {
        name: 'database',
        deps: [Database],
        // null = in-memory persistence, nothing to check
        check: (db: Db | null) => (db ? db.command({ ping: 1 }) : true),
      },
      // liveness: without NATS no event is published or delivered
      ...(ENVIRONMENT.PUBSUB === 'nats'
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
        : []),
    ]),
    // The layers this app stands on.
    NotifierModule.forRoot({
      resendApiKey: ENVIRONMENT.RESEND_API_KEY,
      from: ENVIRONMENT.MAIL_FROM,
      vapid: {
        publicKey: ENVIRONMENT.WEB_PUSH_VAPID_PUBLIC_KEY,
        privateKey: ENVIRONMENT.WEB_PUSH_VAPID_PRIVATE_KEY,
        subject: ENVIRONMENT.WEB_PUSH_SUBJECT,
      },
    }),
    // "this changed, by id" to the person's devices (LiveChanges).
    ChangesModule,
    // This app's own domain.
    NotificationsModule,
  ],
  // Who is calling (ON_REQUEST_HANDLER, SUBSCRIPTION_AUTH) and may they
  // (RESOLVER_HOOK).
  providers: [...authProviders],
})
export class AppModule {}

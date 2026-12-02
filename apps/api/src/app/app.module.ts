import { CoreModule, HealthModule, Module } from '@gapi/core';
import { AltairModule } from '@rxdi/altair';
import { NatsClientService, NatsModule } from '@rxdi/nats';
import type { Db } from 'mongodb';

import { AccountModule } from '@account';
import { AdminModule } from '@admin';
import { AuditModule } from '@audit';
import { authProviders } from '@auth';
import { LambforgeConfig } from '@config';
import { Database, DatabaseModule } from '@database';
import { FormsModule } from '@forms';
import { NotificationsModule } from '@notifications';
import { NotifierModule } from '@notifier';
import { TodosModule } from '@todos';

import { ENVIRONMENT, isDevelopment, serves } from './app.constants';

/**
 * ONE source, several lambdas. Which domains this process serves is decided
 * by its entry file (src/main.<mode>.ts -> src/modes/<mode>.ts): deployed,
 * every domain is its own private subgraph behind the gateway; locally
 * (`src/main.ts`) one process serves them all.
 *
 * Domains never import each other: what two of them need lives in a layer
 * below (audit = who changed what, notifier = telling people).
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
    // External connections are modules: no connection = the app does not
    // start (docs/features/connection-modules.md).
    DatabaseModule.forRoot({
      uri: ENVIRONMENT.MONGO_URI,
      persistence: ENVIRONMENT.PERSISTENCE,
    }),
    // GraphQL playground at /altair - development only, never on the
    // WebSocket-only lambda.
    ...(isDevelopment() && !ENVIRONMENT.SUBSCRIPTIONS_ONLY
      ? [AltairModule.forRoot()]
      : []),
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
    // The layers every domain stands on.
    AuditModule,
    NotifierModule.forRoot({
      resendApiKey: ENVIRONMENT.RESEND_API_KEY,
      from: ENVIRONMENT.MAIL_FROM,
      vapid: {
        publicKey: ENVIRONMENT.WEB_PUSH_VAPID_PUBLIC_KEY,
        privateKey: ENVIRONMENT.WEB_PUSH_VAPID_PRIVATE_KEY,
        subject: ENVIRONMENT.WEB_PUSH_SUBJECT,
      },
    }),
    // The domains this process serves (src/modes/<mode>.ts).
    ...(serves('account') ? [AccountModule, AdminModule, FormsModule] : []),
    ...(serves('todos') ? [TodosModule] : []),
    ...(serves('notifications') ? [NotificationsModule] : []),
  ],
  // Who is calling (ON_REQUEST_HANDLER, SUBSCRIPTION_AUTH) and may they
  // (RESOLVER_HOOK).
  providers: [...authProviders],
})
export class AppModule {}

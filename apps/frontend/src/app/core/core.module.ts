import { Module } from '@rxdi/core';
import { GraphqlModule, InMemoryCache } from '@rxdi/graphql-client';
import { firstValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';

import { authToken, authToken$ } from '@core/auth';
import { requestLang } from '@core/i18n';
import { DOCUMENTS } from '@introspection/documents';

import { ENVIRONMENT } from '../environment';

/** What a WebSocket says it is when it connects (auth/subscription-auth.ts). */
const socketParams = (): Promise<Record<string, string>> =>
  firstValueFrom(
    authToken$.pipe(
      map((token) => ({
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'x-lang': requestLang(),
      })),
    ),
  );

/**
 * The Apollo client (`@rxdi/graphql-client`) - the ONLY way the app talks to
 * the API. Every request carries the signed-in user's token; the documents
 * are the generated map of every `.graphql` file (`npm run introspect`).
 */
@Module({
  imports: [
    GraphqlModule.forRoot(
      {
        async onRequest() {
          const headers = new Headers();
          const token = await authToken();
          if (token) headers.append('authorization', `Bearer ${token}`);
          // the API answers (refusals, e-mails) in the reader's language
          headers.append('x-lang', requestLang());
          return headers;
        },
        cache: new InMemoryCache(),
        cancelPendingRequests: true,
        uri: ENVIRONMENT.GRAPH_URL,
        // lazy: no socket until something subscribes
        pubsub: ENVIRONMENT.GRAPH_WS_URL,
        pubsubOptions: {
          // Asked on EVERY connect, reconnects included: a fresh token. The
          // library's default re-sends the token of the last HTTP request -
          // after an hour without one it has expired, the subscriptions
          // lambda refuses the socket ("exp" claim) and nothing is live.
          connectionParams: () => socketParams(),
        },
      },
      // generated JSON: structurally a DocumentNode map
      DOCUMENTS as never,
    ),
  ],
})
export class CoreModule {}

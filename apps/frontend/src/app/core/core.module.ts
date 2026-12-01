import { Module } from '@rxdi/core';
import { GraphqlModule, InMemoryCache } from '@rxdi/graphql-client';

import { authToken } from '@core/auth';
import { DOCUMENTS } from '@introspection/documents';

import { ENVIRONMENT } from '../environment';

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
          return headers;
        },
        cache: new InMemoryCache(),
        cancelPendingRequests: true,
        uri: ENVIRONMENT.GRAPH_URL,
        // lazy: no socket until something subscribes
        pubsub: ENVIRONMENT.GRAPH_WS_URL,
      },
      // generated JSON: structurally a DocumentNode map
      DOCUMENTS as never,
    ),
  ],
})
export class CoreModule {}

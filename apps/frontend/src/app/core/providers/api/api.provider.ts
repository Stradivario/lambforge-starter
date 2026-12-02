import { Inject, Injectable } from '@rxdi/core';
import { GraphqlSubscriptionClient, importQuery } from '@rxdi/graphql-client';
import type { DocumentNode } from 'graphql';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { BaseGraphqlService, ImportQueryMixin, noRetry } from '@core/base';
import { combineQueries, QueryPart } from '@core/graphql';
import type { DocumentTypes } from '@introspection/documentTypes';
import type { IMutation, IQuery, ISubscription } from '@introspection/index';

/**
 * Typed reads and writes of the app's documents. Callers (store effects)
 * name the document they need - `this.api.read('todos.query.graphql', { openOnly: true })` - so
 * searching a document's name finds every place it is used. No thin
 * per-document wrapper methods, never a hand-rolled `fetch`.
 *
 * App data is live: `no-cache`, and `noRetry()` - a refused or failed
 * request must show at once (the base client retries 5 s x 40 by default).
 */
@Injectable()
export class ApiProvider extends BaseGraphqlService {
  @Inject(GraphqlSubscriptionClient)
  private socket!: GraphqlSubscriptionClient;

  /** One document. */
  read(
    query: DocumentTypes,
    variables?: Record<string, unknown>,
  ): Observable<IQuery> {
    return this.query(
      { query, variables, fetchPolicy: 'no-cache' },
      false,
      noRetry(),
    ).pipe(map(({ data }) => data));
  }

  /**
   * Several documents in ONE request - a page that needs three fields makes
   * one round trip. Their fields come back merged into one `IQuery`, under
   * the real field names. `name` is the operation name the network tab shows.
   */
  readAll(
    name: string,
    parts: Array<Pick<ImportQueryMixin, 'query' | 'variables'>>,
  ): Observable<IQuery> {
    const combined = combineQueries(
      parts.map((q): QueryPart => ({
        // Apollo ships its own copy of `graphql`: same AST, other type.
        document: importQuery(q.query as DocumentTypes) as DocumentNode,
        variables: q.variables,
      })),
      name,
    );
    return this.query(
      {
        query: combined.document,
        variables: combined.variables,
        fetchPolicy: 'no-cache',
      },
      true, // already a document
      noRetry(),
    ).pipe(
      map(({ data }) =>
        Object.assign({}, ...combined.split(data).map((d) => d ?? {})),
      ),
    );
  }

  write(
    mutation: DocumentTypes,
    variables: Record<string, unknown>,
  ): Observable<IMutation> {
    return this.mutate(
      { mutation, variables, fetchPolicy: 'no-cache' },
      false,
      noRetry(),
    ).pipe(map(({ data }) => data));
  }

  /** A subscription document: every event the server pushes, until unsubscribed. */
  listen(
    query: DocumentTypes,
    variables?: Record<string, unknown>,
  ): Observable<ISubscription> {
    return this.subscribe({ query, variables }).pipe(map(({ data }) => data));
  }

  /**
   * Every time the socket is back after a loss (the client reconnects by
   * itself; events published meanwhile were not delivered).
   */
  reconnected(): Observable<void> {
    return new Observable<void>((subscriber) => {
      const off = this.socket.onReconnected(() => subscriber.next());
      return () => off();
    });
  }

  /**
   * Close the WebSocket. A socket is WHO IT WAS when it connected (its token
   * is sent once, at connect): call this when the viewer changes, and the
   * next `listen` connects again as the new user.
   */
  resetSocket(): void {
    this.socket.terminate();
  }
}

import { Inject, Injectable } from '@rxdi/core';
import { GraphqlSubscriptionClient, importQuery } from '@rxdi/graphql-client';
import type { DocumentNode } from 'graphql';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { BaseGraphqlService, ImportQueryMixin, noRetry } from '@core/base';
import { combineQueries, QueryPart } from '@core/graphql';
import type { DocumentTypes } from '@introspection/documentTypes';
import type {
  IChange,
  IMutation,
  IQuery,
  ISubscription,
} from '@introspection/index';

import { forgetChange } from './live-cache';

/**
 * Typed reads and writes of the app's documents. Callers (store effects)
 * name the document they need - `this.api.read('todos.query.graphql', { openOnly: true })` - so
 * searching a document's name finds every place it is used. No thin
 * per-document wrapper methods, never a hand-rolled `fetch`.
 *
 * Apollo's own defaults: no fetch policy is set here (the cache answers,
 * the live `changed` events keep it true - `watch`). `read*` is one-shot,
 * for what does not change under the page. `noRetry()`: a refused or
 * failed request shows at once (the base client retries 5 s x 40).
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
    return this.query({ query, variables }, false, noRetry()).pipe(
      map(({ data }) => data),
    );
  }

  /**
   * One document, kept true: emits from the cache, and again whenever a
   * live change (`changed`) evicted part of it and it was read again. A
   * page loads with this - never a refetch of its own.
   */
  watch(
    query: DocumentTypes,
    variables?: Record<string, unknown>,
  ): Observable<IQuery> {
    return this.watchQuery({ query, variables }).pipe(map(({ data }) => data));
  }

  /** `readAll`, kept true like `watch`: ONE request, merged fields. */
  watchAll(
    name: string,
    parts: Array<Pick<ImportQueryMixin, 'query' | 'variables'>>,
  ): Observable<IQuery> {
    return this.watchEach(name, parts).pipe(
      map((answers) => Object.assign({}, ...answers)),
    );
  }

  /** `readEach`, kept true like `watch`: ONE request, each answer apart. */
  watchEach(
    name: string,
    parts: Array<Pick<ImportQueryMixin, 'query' | 'variables'>>,
  ): Observable<IQuery[]> {
    const combined = this.combined(name, parts);
    return this.watchQuery(
      { query: combined.document, variables: combined.variables },
      true,
    ).pipe(
      map(({ data }) =>
        combined.split(data).map((d) => (d ?? {}) as unknown as IQuery),
      ),
    );
  }

  private combined(
    name: string,
    parts: Array<Pick<ImportQueryMixin, 'query' | 'variables'>>,
  ) {
    return combineQueries(
      parts.map((q): QueryPart => ({
        // Apollo ships its own copy of `graphql`: same AST, other type.
        document: importQuery(q.query as DocumentTypes) as DocumentNode,
        variables: q.variables,
      })),
      name,
    );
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
    return this.readEach(name, parts).pipe(
      map((answers) => Object.assign({}, ...answers)),
    );
  }

  /**
   * Like `readAll` - ONE request - but each document's answer on its own,
   * in order: for two documents that read the same field (two forms).
   */
  readEach(
    name: string,
    parts: Array<Pick<ImportQueryMixin, 'query' | 'variables'>>,
  ): Observable<IQuery[]> {
    const combined = this.combined(name, parts);
    return this.query(
      {
        query: combined.document,
        variables: combined.variables,
      },
      true, // already a document
      noRetry(),
    ).pipe(
      map(({ data }) =>
        combined.split(data).map((d) => (d ?? {}) as unknown as IQuery),
      ),
    );
  }

  write(
    mutation: DocumentTypes,
    variables: Record<string, unknown>,
  ): Observable<IMutation> {
    return this.mutate({ mutation, variables }, false, noRetry()).pipe(
      map(({ data }) => data),
    );
  }

  /** A subscription document: every event the server pushes, until unsubscribed. */
  listen(
    query: DocumentTypes,
    variables?: Record<string, unknown>,
  ): Observable<ISubscription> {
    return this.subscribe({ query, variables }).pipe(map(({ data }) => data));
  }

  /**
   * A live change (`changed`): forget what changed; the queries on screen
   * read it again by themselves (`watch`).
   */
  forget(change: Pick<IChange, 'kind' | 'action' | 'ids'>): void {
    forgetChange(this.graphql.cache as never, change);
  }

  /**
   * After a loss (the socket was away, the tab slept, the device was
   * offline) the changes meanwhile were not pushed: read again what is on
   * screen. The rest of the cache is read when its page opens.
   */
  refreshOpen(): Observable<void> {
    return new Observable<void>((subscriber) => {
      this.graphql
        .refetchQueries({ include: 'active' })
        .then(
          () => subscriber.next(),
          () => subscriber.next(),
        )
        .finally(() => subscriber.complete());
    });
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

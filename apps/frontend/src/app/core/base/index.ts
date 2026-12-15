import { Inject } from '@rxdi/core';
import {
  ApolloClient,
  importQuery,
  MutationOptions,
  QueryOptions,
  SubscriptionOptions,
} from '@rxdi/graphql-client';
import { DocumentNode } from 'graphql';
import { identity, MonoTypeOperatorFunction, Observable, of } from 'rxjs';
import { filter, map, switchMap } from 'rxjs/operators';

import { Without } from '@core/helpers';
import { retryWithDelay } from '@core/operators';
import { DocumentTypes } from '@introspection/documentTypes';
import type { IMutation, IQuery, ISubscription } from '@introspection/index';

/**
 * A network failure is retried 40 times, 5 s apart (200 s) - a page survives
 * an API restart. A GraphQL error (refused, invalid) is never retried.
 */
const retryOnError = <T>() => retryWithDelay<T>(5, 40);

/**
 * For `query` / `mutate`'s `retry`: fail at once. Use it for anything a user
 * triggered (save, delete, pay) and anything whose failure must show now.
 */
export const noRetry = <T>(): MonoTypeOperatorFunction<T> => identity;

/**
 * The typed transport every provider extends: a document is named by its
 * FILE name (`'todos.query.graphql'` - `DocumentTypes` autocompletes it and a
 * typo is a type error), the answer is the generated `IQuery` / `IMutation`.
 */
export class BaseGraphqlService {
  @Inject(ApolloClient)
  public graphql!: ApolloClient;

  /** `raw`: `options.query` is already a document (e.g. combined). */
  query(
    options: ImportQueryMixin,
    raw?: boolean,
    retry: MonoTypeOperatorFunction<{ data: IQuery }> = retryOnError(),
  ): Observable<{ data: IQuery }> {
    return of(options).pipe(
      map((options) => ({
        ...options,
        query: !raw
          ? importQuery(options.query as DocumentTypes)
          : options.query,
      })),
      switchMap((options) => this.graphql.query(options as never) as never),
      retry,
    );
  }

  /**
   * A query that stays open: the answer from the cache (the network the
   * first time), and again every time the cache changes under it - a live
   * change evicts what changed, Apollo reads the evicted part again and
   * this emits the new answer. Never completes; unsubscribe to stop.
   */
  watchQuery(
    options: ImportQueryMixin,
    raw?: boolean,
  ): Observable<{ data: IQuery }> {
    const query = !raw
      ? importQuery(options.query as DocumentTypes)
      : options.query;
    return new Observable<{ data: IQuery; loading?: boolean }>((subscriber) => {
      const watching = this.graphql
        .watchQuery({ ...options, query } as never)
        .subscribe(subscriber as never);
      return () => watching.unsubscribe();
    }).pipe(
      // an evicted part is being read again: wait for the whole answer
      filter((result) => !!result.data && !result.loading),
      map(({ data }) => ({ data })),
    );
  }

  mutate(
    options: ImportMutationMixin,
    raw?: boolean,
    retry: MonoTypeOperatorFunction<{ data: IMutation }> = retryOnError(),
  ): Observable<{ data: IMutation }> {
    return of(options).pipe(
      map((options) => ({
        ...options,
        mutation: !raw ? importQuery(options.mutation) : options.mutation,
      })),
      switchMap((options) => this.graphql.mutate(options as never) as never),
      retry,
    );
  }

  /**
   * A live stream over the WebSocket (`GRAPH_WS_URL`). The socket opens with
   * the first subscription and reconnects by itself; a dropped connection is
   * retried like a failed query.
   */
  subscribe(
    options: ImportSubscriptionMixin,
  ): Observable<{ data: ISubscription }> {
    return of(options).pipe(
      map((options) => ({ ...options, query: importQuery(options.query) })),
      switchMap((options) => this.graphql.subscribe(options as never) as never),
      retryOnError(),
    );
  }
}

export interface ImportQueryMixin extends Without<QueryOptions, 'query'> {
  /** A document name, or (with `raw`) a ready document - e.g. combined. */
  query: DocumentTypes | DocumentNode;
}

export interface ImportMutationMixin extends Without<
  MutationOptions,
  'mutation'
> {
  mutation: DocumentTypes;
}

export interface ImportSubscriptionMixin extends Without<
  SubscriptionOptions,
  'query'
> {
  query: DocumentTypes;
}

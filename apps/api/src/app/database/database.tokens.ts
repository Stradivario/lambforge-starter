import { InjectionToken } from '@gapi/core';
import type { Db } from 'mongodb';
import type { Observable } from 'rxjs';

import type { Persistence } from '@app/app.constants';

export interface DatabaseConfig {
  uri: string;
  /**
   * `mongo`: connect at startup - the app does not start without it.
   * `memory`: no connection; the token resolves to null and the stores keep
   * their data in the process.
   */
  persistence: Persistence;
}

/**
 * The connected MongoDB database, or null with in-memory persistence.
 * Tokens live apart from the module file: a service that injects the token
 * would otherwise import the module, which imports the services (a cycle).
 */
export const Database = new InjectionToken<Db | null>('database');
export type Database = Db | null;

/** Every collection of the product. Lowercase plural; one owner domain each. */
export const COLLECTIONS = [
  'users',
  'todos',
  'activity',
  'notifications',
  'notification_events',
  'notification_preferences',
  'push_subscriptions',
] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

/** Equality on top-level fields, or membership in a list. */
export type Where<T> = { [K in keyof T]?: T[K] | { in: T[K][] } };

/**
 * One collection of documents with a string `id`. The same small contract
 * over MongoDB and over process memory (development, specs, e2e), so a
 * service never knows which one it has.
 *
 * RULE: every `where` carries the owner (`userId`) - or, in a multi-tenant
 * app, the tenant (skill `multi-tenancy`). A store never reads or changes
 * by id alone unless the caller has just proven access to that record.
 */
export interface Collection<T extends { id: string }> {
  find(where: Where<T>): Observable<T[]>;
  findOne(where: Where<T>): Observable<T | null>;
  insert(doc: T): Observable<T>;
  /** Insert unless a document with this id exists. true = it was inserted. */
  insertIfAbsent(doc: T): Observable<boolean>;
  /** Change the fields in `set` of the FIRST match; null when nothing matched. */
  update(where: Where<T>, set: Partial<T>): Observable<T | null>;
  /** Change every match; the number of matches. */
  updateMany(where: Where<T>, set: Partial<T>): Observable<number>;
  /** Delete every match; the number deleted. */
  remove(where: Where<T>): Observable<number>;
}

export interface Stores {
  collection<T extends { id: string }>(name: CollectionName): Collection<T>;
}

export const Stores = new InjectionToken<Stores>('stores');

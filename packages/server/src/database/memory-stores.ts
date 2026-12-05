import { defer, Observable, of } from 'rxjs';

import type {
  Collection,
  CollectionName,
  Stores,
  Where,
} from './database.tokens';

const matches = <T>(doc: T, where: Where<T>): boolean =>
  Object.entries(where).every(([key, expected]) => {
    const actual = (doc as Record<string, unknown>)[key] ?? null;
    if (expected && typeof expected === 'object' && 'in' in expected) {
      return (expected as { in: unknown[] }).in.includes(actual);
    }
    return actual === (expected ?? null);
  });

/** A copy on the way in and on the way out: callers never share an object. */
const copy = <T>(value: T): T => structuredClone(value);

class MemoryCollection<T extends { id: string }> implements Collection<T> {
  private docs: T[] = [];

  find(where: Where<T>): Observable<T[]> {
    return defer(() =>
      of(this.docs.filter((d) => matches(d, where)).map(copy)),
    );
  }

  findOne(where: Where<T>): Observable<T | null> {
    return defer(() => {
      const doc = this.docs.find((d) => matches(d, where));
      return of(doc ? copy(doc) : null);
    });
  }

  insert(doc: T): Observable<T> {
    return defer(() => {
      this.docs.push(copy(doc));
      return of(copy(doc));
    });
  }

  insertIfAbsent(doc: T): Observable<boolean> {
    return defer(() => {
      if (this.docs.some((d) => d.id === doc.id)) return of(false);
      this.docs.push(copy(doc));
      return of(true);
    });
  }

  update(where: Where<T>, set: Partial<T>): Observable<T | null> {
    return defer(() => {
      const doc = this.docs.find((d) => matches(d, where));
      if (!doc) return of(null);
      Object.assign(doc, copy(set));
      return of(copy(doc));
    });
  }

  updateMany(where: Where<T>, set: Partial<T>): Observable<number> {
    return defer(() => {
      const found = this.docs.filter((d) => matches(d, where));
      found.forEach((doc) => Object.assign(doc, copy(set)));
      return of(found.length);
    });
  }

  remove(where: Where<T>): Observable<number> {
    return defer(() => {
      const before = this.docs.length;
      this.docs = this.docs.filter((d) => !matches(d, where));
      return of(before - this.docs.length);
    });
  }
}

/**
 * Every collection in the process memory: development without MongoDB, specs
 * and e2e (`PERSISTENCE=memory`). Lost on restart, not shared between
 * replicas: never the production store.
 */
export class MemoryStores implements Stores {
  private collections = new Map<string, MemoryCollection<{ id: string }>>();

  collection<T extends { id: string }>(name: CollectionName): Collection<T> {
    if (!this.collections.has(name)) {
      this.collections.set(name, new MemoryCollection());
    }
    return this.collections.get(name) as unknown as Collection<T>;
  }
}

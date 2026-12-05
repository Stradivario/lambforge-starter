import type {
  Collection as MongoCollection,
  Db,
  Document,
  Filter,
} from 'mongodb';
import { defer, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type {
  Collection,
  CollectionName,
  Stores,
  Where,
} from './database.tokens';

/** `id` is stored as `_id` (a string the app generates - never an ObjectId). */
function toFilter<T>(where: Where<T>): Filter<Document> {
  const filter: Record<string, unknown> = {};
  for (const [key, expected] of Object.entries(where)) {
    const field = key === 'id' ? '_id' : key;
    filter[field] =
      expected && typeof expected === 'object' && 'in' in expected
        ? { $in: (expected as { in: unknown[] }).in }
        : (expected ?? null);
  }
  return filter as Filter<Document>;
}

const toDocument = <T extends { id: string }>({
  id,
  ...rest
}: T): Document => ({
  _id: id,
  ...rest,
});

const fromDocument = <T>(doc: Document | null): T | null => {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest } as T;
};

const toSet = <T>(set: Partial<T>): Document => {
  const { id: _id, ...rest } = set as Record<string, unknown>;
  return rest;
};

/**
 * A collection in MongoDB. The driver's promises are wrapped in `defer` - the
 * query runs when someone subscribes, and the result is an Observable like
 * everything else.
 */
class MongoStore<T extends { id: string }> implements Collection<T> {
  constructor(private collection: MongoCollection<Document>) {}

  find(where: Where<T>): Observable<T[]> {
    return defer(() => this.collection.find(toFilter(where)).toArray()).pipe(
      map((docs) => docs.map((d) => fromDocument<T>(d) as T)),
    );
  }

  findOne(where: Where<T>): Observable<T | null> {
    return defer(() => this.collection.findOne(toFilter(where))).pipe(
      map((doc) => fromDocument<T>(doc)),
    );
  }

  insert(doc: T): Observable<T> {
    return defer(() => this.collection.insertOne(toDocument(doc))).pipe(
      map(() => doc),
    );
  }

  insertIfAbsent(doc: T): Observable<boolean> {
    const { _id, ...rest } = toDocument(doc);
    return defer(() =>
      this.collection.updateOne(
        { _id },
        { $setOnInsert: rest },
        { upsert: true },
      ),
    ).pipe(map((result) => result.upsertedCount === 1));
  }

  update(where: Where<T>, set: Partial<T>): Observable<T | null> {
    return defer(() =>
      this.collection.findOneAndUpdate(
        toFilter(where),
        { $set: toSet(set) },
        { returnDocument: 'after' },
      ),
    ).pipe(map((doc) => fromDocument<T>(doc)));
  }

  updateMany(where: Where<T>, set: Partial<T>): Observable<number> {
    return defer(() =>
      this.collection.updateMany(toFilter(where), { $set: toSet(set) }),
    ).pipe(map((result) => result.matchedCount));
  }

  remove(where: Where<T>): Observable<number> {
    return defer(() => this.collection.deleteMany(toFilter(where))).pipe(
      map((result) => result.deletedCount),
    );
  }
}

/** What every owner-scoped list reads by. Created at startup (idempotent). */
export const INDEXES: Record<CollectionName, Document[]> = {
  users: [{ email: 1 }],
  todos: [
    { userId: 1, createdAt: -1 },
    { done: 1, dueDate: 1 },
  ],
  activity: [{ userId: 1, at: -1 }, { at: -1 }],
  notifications: [{ userId: 1, createdAt: -1 }],
  // the outbox: what is still to deliver, oldest first
  notification_events: [{ status: 1, createdAt: 1 }, { createdAt: -1 }],
  notification_preferences: [],
  push_subscriptions: [{ userId: 1 }, { endpoint: 1 }],
};

export class MongoStores implements Stores {
  constructor(private db: Db) {}

  collection<T extends { id: string }>(name: CollectionName): Collection<T> {
    return new MongoStore<T>(this.db.collection(name));
  }
}

import { Module, ModuleWithServices } from '@gapi/core';
import { Db, MongoClient } from 'mongodb';

import { Database, DatabaseConfig, Stores } from './database.tokens';
import { MemoryStores } from './memory-stores';
import { INDEXES, MongoStores } from './mongo-stores';

/**
 * The MongoDB connection and the document stores on top of it. `Database` is
 * a lazy async factory that `Bootstrap()` awaits before controllers and
 * services start: a failed connection rejects it, the app does not start and
 * the pod fails its health check - instead of running "Ready" but broken.
 *
 * Rules (docs/features/connection-modules.md):
 * - the provider object is built INSIDE forRoot (a fresh object per call) -
 *   @rxdi/core rewrites the object it registers;
 * - the connect logic is inline in the factory, never a top-level helper;
 * - never connect in a service's `OnInit` (it is not awaited), never
 *   `try/catch` the connect just to log.
 */
@Module()
export class DatabaseModule {
  static forRoot({ uri, persistence }: DatabaseConfig): ModuleWithServices {
    return {
      module: DatabaseModule,
      providers: [
        {
          provide: Database,
          lazy: true,
          useFactory: async () => {
            if (persistence === 'memory') {
              console.log('[database] in-memory persistence (no MongoDB)');
              return null;
            }
            // Small pool, no idle connections: many warm pods must not pin
            // connections they do not use.
            const options = {
              maxPoolSize: 5,
              minPoolSize: 0,
              maxIdleTimeMS: 60_000,
              serverSelectionTimeoutMS: 10_000,
            };
            let client = await MongoClient.connect(uri, options);
            // A replica set reached through ONE address (a load-balanced
            // Service, or `directConnection=true`) sends each operation to
            // whichever member answers: on a secondary every write and read
            // fails with "not primary". Ask the member who the set is and
            // reconnect to all of them by name - the driver then follows the
            // primary, also across fail-overs.
            const hello = (await client.db('admin').command({ hello: 1 })) as {
              setName?: string;
              hosts?: string[];
            };
            const target = new URL(uri);
            if (
              hello.setName &&
              hello.hosts?.length &&
              !target.searchParams.has('replicaSet')
            ) {
              target.host = hello.hosts.join(',');
              target.searchParams.delete('directConnection');
              target.searchParams.set('replicaSet', hello.setName);
              const members = new MongoClient(target.toString(), options);
              // The members' own names must resolve from this pod; when they
              // do not, keep the single address (it still works on the
              // primary) and say why.
              const joined = await members
                .connect()
                .then(() => members.db('admin').command({ ping: 1 }))
                .then(
                  () => true,
                  (e: Error) => {
                    console.error(
                      `[database] replica set "${hello.setName}" members unreachable (${e.message}); staying on ${target.protocol}//… single address`,
                    );
                    return members.close().then(() => false);
                  },
                );
              if (joined) {
                await client.close();
                client = members;
                console.log(
                  `[database] replica set "${hello.setName}": ${hello.hosts.join(', ')}`,
                );
              }
            }
            const db = client.db();
            await Promise.all(
              Object.entries(INDEXES).flatMap(([name, indexes]) =>
                indexes.map((index) => db.collection(name).createIndex(index)),
              ),
            );
            console.log(`[database] connected to "${db.databaseName}"`);
            return db;
          },
        },
        {
          provide: Stores,
          deps: [Database],
          // `Database` is lazy (async), so whatever depends on it is lazy too.
          lazy: true,
          // The database is null with in-memory persistence.
          useFactory: (db: Db | null) =>
            db ? new MongoStores(db) : new MemoryStores(),
        },
      ],
    };
  }
}

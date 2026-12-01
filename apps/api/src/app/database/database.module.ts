import { Module, ModuleWithServices } from '@gapi/core';
import { MongoClient } from 'mongodb';

import { Database, DatabaseConfig } from './database.tokens';

/**
 * The MongoDB connection. `Database` is a lazy async factory that
 * `Bootstrap()` awaits before controllers and services start: a failed
 * connection rejects it, the app does not start and the pod fails its health
 * check - instead of running "Ready" but broken.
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
            const client = await MongoClient.connect(uri, {
              maxPoolSize: 5,
              minPoolSize: 0,
              maxIdleTimeMS: 60_000,
              serverSelectionTimeoutMS: 10_000,
            });
            const db = client.db();
            console.log(`[database] connected to "${db.databaseName}"`);
            return db;
          },
        },
      ],
    };
  }
}

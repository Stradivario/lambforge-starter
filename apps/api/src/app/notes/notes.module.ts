import { Module } from '@gapi/core';
import type { Db } from 'mongodb';

import { Database } from '@database';

import { MemoryNotesRepository } from './memory-notes.repository';
import { MongoNotesRepository } from './mongo-notes.repository';
import { NotesController } from './notes.controller';
import { NotesEvents } from './notes.events';
import { NotesPubSubController } from './notes.pubsub.controller';
import { NotesService } from './notes.service';
import { NotesRepository } from './notes.tokens';

/**
 * A feature = one module: controllers (thin; queries + mutations, and
 * subscriptions in `*.pubsub.controller.ts`) + service (logic) + events
 * (what it publishes) + types + repository. Copy this folder to start a new one (skill `add-feature`).
 */
@Module({
  controllers: [NotesController, NotesPubSubController],
  providers: [
    NotesService,
    NotesEvents,
    {
      provide: NotesRepository,
      deps: [Database],
      // `Database` is a lazy (async) provider, so whatever depends on it is
      // lazy too: Bootstrap waits for both before the service is created.
      lazy: true,
      // The database is null with in-memory persistence (database.tokens.ts).
      useFactory: (db: Db | null) =>
        db ? new MongoNotesRepository(db) : new MemoryNotesRepository(),
    },
  ],
})
export class NotesModule {}

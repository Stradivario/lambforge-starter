import { Collection, Db, ObjectId } from 'mongodb';
import { defer, Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';

import type { NoteRecord, NotesRepository } from './notes.tokens';

interface NoteDocument {
  _id: ObjectId;
  ownerId: string;
  title: string;
  body: string;
  createdAt: Date;
}

const toRecord = (d: NoteDocument): NoteRecord => ({
  id: String(d._id),
  ownerId: d.ownerId,
  title: d.title,
  body: d.body,
  createdAt: d.createdAt.toISOString(),
});

/**
 * Notes in MongoDB (collection `notes`). Every query carries `ownerId`.
 * Promise APIs of the driver are wrapped in `defer` - the query runs when
 * someone subscribes, and the result is an Observable like everything else.
 */
export class MongoNotesRepository implements NotesRepository {
  private readonly notes: Collection<NoteDocument>;

  constructor(db: Db) {
    this.notes = db.collection<NoteDocument>('notes');
  }

  list(ownerId: string): Observable<NoteRecord[]> {
    return defer(() =>
      this.notes.find({ ownerId }).sort({ createdAt: -1 }).toArray(),
    ).pipe(map((docs) => docs.map(toRecord)));
  }

  insert(note: Omit<NoteRecord, 'id'>): Observable<NoteRecord> {
    const doc: NoteDocument = {
      _id: new ObjectId(),
      ownerId: note.ownerId,
      title: note.title,
      body: note.body,
      createdAt: new Date(note.createdAt),
    };
    return defer(() => this.notes.insertOne(doc)).pipe(
      map(() => toRecord(doc)),
    );
  }

  remove(ownerId: string, id: string): Observable<boolean> {
    // An id that is not an ObjectId can not exist: not found, not a crash.
    if (!ObjectId.isValid(id)) return of(false);
    return defer(() =>
      this.notes.deleteOne({ _id: new ObjectId(id), ownerId }),
    ).pipe(map(({ deletedCount }) => deletedCount === 1));
  }
}

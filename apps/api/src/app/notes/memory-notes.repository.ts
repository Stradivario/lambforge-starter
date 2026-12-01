import { Observable, of } from 'rxjs';

import type { NoteRecord, NotesRepository } from './notes.tokens';

/**
 * Notes in the process memory: development without MongoDB, specs and e2e
 * (`PERSISTENCE=memory`). Same contract as the Mongo repository - newest
 * first, everything scoped by owner. Lost on restart, not shared between
 * replicas: never the production store.
 */
export class MemoryNotesRepository implements NotesRepository {
  private notes: NoteRecord[] = [];
  private nextId = 1;

  list(ownerId: string): Observable<NoteRecord[]> {
    return of(this.notes.filter((n) => n.ownerId === ownerId));
  }

  insert(note: Omit<NoteRecord, 'id'>): Observable<NoteRecord> {
    const record: NoteRecord = { ...note, id: `note-${this.nextId++}` };
    this.notes = [record, ...this.notes];
    return of(record);
  }

  remove(ownerId: string, id: string): Observable<boolean> {
    const before = this.notes.length;
    this.notes = this.notes.filter(
      (n) => !(n.id === id && n.ownerId === ownerId),
    );
    return of(this.notes.length < before);
  }
}

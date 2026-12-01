import { InjectionToken } from '@gapi/core';
import type { Observable } from 'rxjs';

/** A note as it is stored. `createdAt` is an ISO date string. */
export interface NoteRecord {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  createdAt: string;
}

/**
 * Where notes live. Two implementations, picked in notes.module.ts by the
 * `Database` token: MongoDB (`mongo-notes.repository.ts`) or the process
 * memory (`memory-notes.repository.ts` - development, specs, e2e).
 *
 * EVERY method takes the owner: a repository never reads or deletes by id
 * alone, so one user can not reach another's data whatever the service does.
 */
export interface NotesRepository {
  list(ownerId: string): Observable<NoteRecord[]>;
  insert(note: Omit<NoteRecord, 'id'>): Observable<NoteRecord>;
  /** true when a note of this owner was deleted. */
  remove(ownerId: string, id: string): Observable<boolean>;
}

export const NotesRepository = new InjectionToken<NotesRepository>(
  'notes-repository',
);

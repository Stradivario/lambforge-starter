import { Boom, Inject, Injectable } from '@gapi/core';
import { INote, INoteInput, validateNote } from '@starter/shared';
import { Observable, throwError } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { NotesEvents } from './notes.events';
import { NoteRecord, NotesRepository } from './notes.tokens';

const toNote = ({ id, title, body, createdAt }: NoteRecord): INote => ({
  id,
  title,
  body,
  createdAt,
});

/**
 * The notes of one user. All logic lives here (the controller only unpacks
 * arguments) and everything is an Observable: resolvers return it as is.
 * Errors are `Boom` with a message the user can act on. Every change is
 * also published (`NotesEvents`) for the `noteEvents` subscription.
 */
@Injectable()
export class NotesService {
  constructor(
    @Inject(NotesRepository) private repository: NotesRepository,
    private events: NotesEvents,
  ) {}

  list(ownerId: string): Observable<INote[]> {
    return this.repository
      .list(ownerId)
      .pipe(map((notes) => notes.map(toNote)));
  }

  create(ownerId: string, input: INoteInput): Observable<INote> {
    const problem = validateNote(input);
    if (problem) return throwError(() => Boom.badRequest(problem));
    return this.repository
      .insert({
        ownerId,
        title: input.title.trim(),
        body: input.body ?? '',
        createdAt: new Date().toISOString(),
      })
      .pipe(
        map(toNote),
        // tell the user's other tabs / devices (the subscription `noteEvents`)
        switchMap((note) => this.events.created(ownerId, note)),
      );
  }

  remove(ownerId: string, id: string): Observable<boolean> {
    return this.repository.remove(ownerId, id).pipe(
      map((removed) => {
        if (!removed) {
          throw Boom.notFound(
            `Note "${id}" was not found among your notes - it may already be deleted.`,
          );
        }
        return true;
      }),
      switchMap(() => this.events.deleted(ownerId, id)),
    );
  }
}

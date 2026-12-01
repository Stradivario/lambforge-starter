import { Injectable, PubSubService } from '@gapi/core';
import type { INote, INoteEvent } from '@starter/shared';
import { defer, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

/**
 * The channel of ONE user's note events. A channel per audience: the broker
 * routes an event only to the pods holding that user's sockets, and nothing
 * has to be filtered (or could leak) in the subscription.
 *
 * NATS subjects: `.` separates tokens and `*` / `>` are wildcards - an id is
 * reduced to plain characters so it can never widen the subscription.
 */
export const noteEventsChannel = (ownerId: string) =>
  `notes.${ownerId.replace(/[^A-Za-z0-9_-]/g, '_')}`;

/**
 * Publishes what happened to a user's notes. With NATS the event reaches
 * every replica and the subscriptions lambda; the API pod that handled the
 * mutation holds no sockets itself.
 */
@Injectable()
export class NotesEvents {
  constructor(private pubsub: PubSubService) {}

  created(ownerId: string, note: INote): Observable<INote> {
    return this.publish(ownerId, {
      type: 'CREATED',
      noteId: note.id,
      note,
    }).pipe(map(() => note));
  }

  deleted(ownerId: string, noteId: string): Observable<boolean> {
    return this.publish(ownerId, { type: 'DELETED', noteId, note: null }).pipe(
      map(() => true),
    );
  }

  /**
   * The change is already saved: a failed publish is logged, never turned
   * into a failed mutation (subscribers catch up on their next load).
   */
  private publish(ownerId: string, event: INoteEvent): Observable<void> {
    return defer(() =>
      Promise.resolve(this.pubsub.publish(noteEventsChannel(ownerId), event)),
    ).pipe(
      map(() => undefined),
      catchError((e: Error) => {
        console.error('[notes] event not published:', e.message);
        return of(undefined);
      }),
    );
  }
}

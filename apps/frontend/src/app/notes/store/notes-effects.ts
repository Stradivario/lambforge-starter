import { Inject, Injectable } from '@rxdi/core';
import { createEffect, ofType } from '@rxdi/redux-store';
import { validateNote } from '@starter/shared';
import { EMPTY, Observable, of, timer } from 'rxjs';
import {
  catchError,
  exhaustMap,
  filter,
  map,
  mergeMap,
  switchMap,
  withLatestFrom,
} from 'rxjs/operators';

import { ApiProvider } from '@core/providers';
import { isSignedIn, SessionService } from '@core/session';

import {
  arm,
  createNote,
  deleteFailed,
  deleteNote,
  disarm,
  enterNotes,
  failed,
  noteCreated,
  noteDeleted,
  noteEventReceived,
  notesLoaded,
} from './notes-actions';
import type { NotesState } from './notes-state';

type State$ = Observable<NotesState>;

/** A GraphQL / network error as the sentence the API wrote for the user. */
const messageOf = (e: unknown): string => {
  const error = e as {
    graphQLErrors?: { message: string }[];
    message?: string;
  };
  return (
    error?.graphQLErrors?.[0]?.message ??
    error?.message ??
    'Something went wrong. Try again.'
  );
};

/**
 * Everything the notes screen does with the outside world. Components only
 * dispatch; every request goes through here, each effect named after the
 * document it sends. Registered in `NotesStore`'s `createEpicRegistry(...)` -
 * an effect that is not listed there never runs.
 *
 * Flattening is chosen on purpose: `switchMap` = only the latest matters
 * (loads), `exhaustMap` = ignore a double click while one is in flight
 * (create), `mergeMap` = independent, in parallel (deletes).
 */
@Injectable()
export class NotesEffects {
  @Inject(ApiProvider)
  private api!: ApiProvider;

  @Inject(SessionService)
  private session!: SessionService;

  /**
   * Load when the page opens - once a signed-in user is known, and again
   * after every later sign-in (a guest's request would only be refused).
   */
  notes$ = createEffect()((action$) =>
    action$.pipe(
      ofType(enterNotes),
      switchMap(() => this.session.signedIn$),
      switchMap(() =>
        this.api.read('notes.query.graphql').pipe(
          map(({ notes }) => notesLoaded(notes)),
          catchError((e) => of(failed(messageOf(e)))),
        ),
      ),
    ),
  );

  /**
   * Live: what the same account does in another tab or device shows up here.
   * A socket is who it was when it connected, so every change of viewer
   * closes it; a signed-in viewer then subscribes again (as themselves), a
   * guest does not. `switchMap` also ends the previous subscription.
   */
  noteEvents$ = createEffect()((action$) =>
    action$.pipe(
      ofType(enterNotes),
      switchMap(() => this.session.viewer$),
      switchMap((viewer) => {
        this.api.resetSocket();
        return isSignedIn(viewer)
          ? this.api.listen('note-events.subscription.graphql').pipe(
              map(({ noteEvents }) => noteEventReceived(noteEvents)),
              // a lost stream must not end the effect: the next viewer /
              // page visit subscribes again
              catchError(() => EMPTY),
            )
          : EMPTY;
      }),
    ),
  );

  createNote$ = createEffect()((action$, state$: State$) =>
    action$.pipe(
      ofType(createNote),
      // the state BEFORE the action: the draft is what the user sees
      withLatestFrom(state$),
      filter(([, state]) => !validateNote(state.draft)),
      exhaustMap(([, state]) =>
        this.api
          .write('create-note.mutation.graphql', { input: state.draft })
          .pipe(
            map(({ createNote: note }) => noteCreated(note)),
            catchError((e) => of(failed(messageOf(e)))),
          ),
      ),
    ),
  );

  deleteNote$ = createEffect()((action$) =>
    action$.pipe(
      ofType(deleteNote),
      mergeMap(({ payload: id }) =>
        this.api.write('delete-note.mutation.graphql', { id }).pipe(
          map(() => noteDeleted(id)),
          catchError((e) => of(deleteFailed({ id, message: messageOf(e) }))),
        ),
      ),
    ),
  );

  /** An armed delete button calms down by itself after 4 s. */
  disarm$ = createEffect()((action$) =>
    action$.pipe(
      ofType(arm),
      switchMap(({ payload }) => timer(4000).pipe(map(() => disarm(payload)))),
    ),
  );
}

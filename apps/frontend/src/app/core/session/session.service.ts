import { Inject, Injectable } from '@rxdi/core';
import { defer, Observable, of } from 'rxjs';
import {
  catchError,
  distinctUntilChanged,
  filter,
  map,
  shareReplay,
  switchMap,
} from 'rxjs/operators';

import { ViewerProvider } from '@core/providers';
import type { IViewer } from '@introspection/index';

/** Signed out, or the API could not be asked. */
export const GUEST_VIEWER: IViewer = { id: 'guest', role: 'GUEST' };

export const isSignedIn = (viewer: IViewer) => viewer.role !== 'GUEST';

/** The sign-in module (Firebase): loaded on first use, never in the main bundle. */
const platformAuth = () => defer(() => import('@core/auth/platform-auth'));

/**
 * Who is using the app. One stream, `viewer$`:
 *   Firebase restores the session -> the API is asked who that is (the role
 *   is the API's decision, never the client's) -> every sign-in / sign-out
 *   asks again.
 * It emits only after the first answer, so "no value yet" = still checking.
 * A singleton shared by every component and store effect (`shareReplay`).
 */
@Injectable()
export class SessionService {
  @Inject(ViewerProvider)
  private viewerProvider!: ViewerProvider;

  readonly viewer$: Observable<IViewer> = platformAuth().pipe(
    switchMap((auth) => {
      auth.initPlatformAuth();
      return auth.platformUser$;
    }),
    // undefined = Firebase is still restoring the session
    filter((user) => user !== undefined),
    map((user) => user?.uid ?? ''),
    distinctUntilChanged(),
    switchMap(() =>
      this.viewerProvider.viewer().pipe(catchError(() => of(GUEST_VIEWER))),
    ),
    shareReplay(1),
  );

  /** Emits each time a signed-in viewer is known (first load, a sign-in). */
  readonly signedIn$: Observable<IViewer> = defer(() => this.viewer$).pipe(
    filter(isSignedIn),
  );

  signInWithGoogle(): Observable<void> {
    return platformAuth().pipe(switchMap((auth) => auth.signInWithGoogle()));
  }

  signInWithEmail(email: string, password: string): Observable<void> {
    return platformAuth().pipe(
      switchMap((auth) => auth.signInWithEmail(email, password)),
    );
  }

  signOut(): Observable<void> {
    return platformAuth().pipe(switchMap((auth) => auth.signOutPlatform()));
  }

  /** A sign-in error as a sentence for the user. */
  message(error: unknown): Observable<string> {
    return platformAuth().pipe(map((auth) => auth.signInMessage(error)));
  }
}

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

import { ApiProvider } from '@core/providers';
import type { IMe } from '@introspection/index';

/** A second factor of the account (see core/auth/platform-auth.ts). */
export interface SecondFactor {
  index: number;
  kind: 'totp' | 'phone';
  label: string;
}

/** Signed out, or the API could not be asked. */
export const GUEST_ME: IMe = {
  viewer: { id: 'guest', role: 'GUEST', emailVerified: false },
  firstSeenAt: null,
};

export const isSignedIn = (me: IMe | null | undefined) =>
  !!me && me.viewer.role !== 'GUEST';

/** The sign-in module (Firebase): loaded on first use, never in the main bundle. */
const platformAuth = () => defer(() => import('@core/auth/platform-auth'));

/**
 * Who is using the app. One stream, `me$`:
 *   Firebase restores the session -> the API is asked who that is and what
 *   they belong to (the role is the API's decision, never the client's) ->
 *   every sign-in / sign-out asks again.
 * It emits only after the first answer, so "no value yet" = still checking.
 * A singleton shared by the app store (`shareReplay`).
 */
@Injectable()
export class SessionService {
  @Inject(ApiProvider)
  private api!: ApiProvider;

  readonly me$: Observable<IMe> = platformAuth().pipe(
    switchMap((auth) => {
      auth.initPlatformAuth();
      return auth.platformUser$;
    }),
    // undefined = Firebase is still restoring the session
    filter((user) => user !== undefined),
    map((user) => user?.uid ?? ''),
    distinctUntilChanged(),
    switchMap(() => this.me()),
    shareReplay(1),
  );

  /** Ask again (a guest is refused: that IS the answer "not signed in"). */
  me(): Observable<IMe> {
    return this.api.read('me.query.graphql').pipe(
      map(({ me }) => me),
      catchError(() => of(GUEST_ME)),
    );
  }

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

  /** Send Firebase's verification e-mail; the link returns to `continueUrl`. */
  sendVerificationEmail(continueUrl: string): Observable<void> {
    return platformAuth().pipe(
      switchMap((auth) => auth.sendVerificationEmail(continueUrl)),
    );
  }

  /**
   * The link was clicked: refresh the account and ask the API again (the
   * session's `me$` does not re-ask for the same account).
   */
  refreshVerification(): Observable<IMe> {
    return platformAuth().pipe(
      switchMap((auth) => auth.refreshVerification()),
      switchMap(() => this.me()),
    );
  }

  // --- two-factor sign-in (the account has a second factor enrolled) ---

  /**
   * The second factors to choose from when a sign-in failed because one is
   * required - an empty list for any other failure.
   */
  secondFactors(error: unknown): Observable<SecondFactor[]> {
    return platformAuth().pipe(map((auth) => auth.secondFactors(error)));
  }

  /**
   * A phone factor: send the SMS; emits its verification id. `challenge` is
   * the error the first step failed with - the caller keeps it.
   */
  sendSecondFactorCode(challenge: unknown, index: number): Observable<string> {
    return platformAuth().pipe(
      switchMap((auth) => auth.sendSecondFactorCode(challenge, index)),
    );
  }

  /** Finish the sign-in with the code of the authenticator app / the SMS. */
  verifySecondFactor(
    challenge: unknown,
    index: number,
    code: string,
    verificationId = '',
  ): Observable<void> {
    return platformAuth().pipe(
      switchMap((auth) =>
        auth.verifySecondFactor(challenge, index, code, verificationId),
      ),
    );
  }

  /**
   * Why a sign-in failed: a dictionary key (`sign-in.error.*`) when we have
   * a sentence for it, else the error's own message.
   */
  problem(error: unknown): Observable<{ key: string; message: string }> {
    return platformAuth().pipe(
      map((auth) => ({
        key: auth.signInProblem(error),
        message: auth.signInMessage(error),
      })),
    );
  }
}

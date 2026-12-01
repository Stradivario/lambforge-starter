import { BehaviorSubject, firstValueFrom, from, Observable } from 'rxjs';
import { switchMap, take } from 'rxjs/operators';

type TokenSource = () => Promise<string | null>;

/**
 * Where the Apollo client gets the `Authorization` token from. Signed-out by
 * default; the sign-in (Firebase, loaded on demand) plugs its ID token in
 * when it starts (`initPlatformAuth`). Kept apart from `platform-auth.ts` so
 * the main bundle never imports Firebase.
 */
export const authTokenSource$ = new BehaviorSubject<TokenSource>(() =>
  Promise.resolve(null),
);

/** The current token (fresh: Firebase refreshes it hourly), or null. */
export const authToken$: Observable<string | null> = authTokenSource$.pipe(
  take(1),
  switchMap((source) => from(source())),
);

/** For Apollo's promise-based `onRequest`. */
export const authToken = () => firstValueFrom(authToken$);

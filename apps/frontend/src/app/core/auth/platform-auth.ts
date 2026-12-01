import { FirebaseApp, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { BehaviorSubject } from 'rxjs';

import { authTokenSource$ } from './auth-token';
import { FIREBASE_CONFIG } from './firebase.config';

/**
 * Sign-in (Firebase Auth). A LAZY module: loaded with `import()` by
 * `@core/session`, never re-exported from the `@core/auth` entry point - a
 * barrel that re-exports it puts the whole Firebase SDK in the main bundle.
 *
 * The ID token goes to the API as `Authorization: Bearer <token>`; the API
 * (or the gateway in front of it) decides the role.
 */
export interface PlatformUser {
  uid: string;
  email: string | null;
  name: string | null;
  photo: string | null;
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

/** undefined = not known yet (Firebase restoring the session). */
export const platformUser$ = new BehaviorSubject<
  PlatformUser | null | undefined
>(undefined);

function ensureAuth(): Auth {
  if (!auth) {
    app = initializeApp(FIREBASE_CONFIG, 'platform');
    auth = getAuth(app);
    onIdTokenChanged(auth, (u: User | null) =>
      platformUser$.next(
        u
          ? {
              uid: u.uid,
              email: u.email,
              name: u.displayName,
              photo: u.photoURL,
            }
          : null,
      ),
    );
  }
  return auth;
}

export function initPlatformAuth(): void {
  ensureAuth();
  // From now on every GraphQL request carries the signed-in user's token.
  authTokenSource$.next(platformIdToken);
}

export async function signInWithGoogle(): Promise<void> {
  await signInWithPopup(ensureAuth(), new GoogleAuthProvider());
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<void> {
  await signInWithEmailAndPassword(ensureAuth(), email, password);
}

export async function signOutPlatform(): Promise<void> {
  await signOut(ensureAuth());
}

/** Fresh ID token (Firebase refreshes it hourly), or null when signed out. */
export async function platformIdToken(): Promise<string | null> {
  const u = ensureAuth().currentUser;
  return u ? u.getIdToken() : null;
}

/** A sign-in error as a sentence for the user. */
export function signInMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'The Google window was closed.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'Email or password is not right.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'No connection. Check your network.';
    case 'auth/unauthorized-domain':
      return 'This site is not allowed to sign in yet: add its host to the Firebase project’s authorized domains.';
    default:
      return (
        (e as Error)?.message?.replace(/^Firebase:\s*/, '') || 'Sign-in failed.'
      );
  }
}

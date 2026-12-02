import { FirebaseApp, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  getMultiFactorResolver,
  GoogleAuthProvider,
  MultiFactorError,
  MultiFactorResolver,
  onIdTokenChanged,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  TotpMultiFactorGenerator,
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

/**
 * E-mail verification. An invitation is accepted only by a verified e-mail;
 * an e-mail/password account is unverified until its owner clicks the link
 * Firebase sends. `continueUrl` brings them back to the page they were on.
 */
export async function sendVerificationEmail(
  continueUrl: string,
): Promise<void> {
  const user = ensureAuth().currentUser;
  if (!user)
    throw Object.assign(new Error('Not signed in'), {
      code: 'auth/no-current-user',
    });
  await sendEmailVerification(user, { url: continueUrl });
}

/**
 * After the link was clicked (in any tab): reload the account and take a
 * fresh token, so the API sees `email_verified: true`. Answers whether it is.
 */
export async function refreshVerification(): Promise<boolean> {
  const user = ensureAuth().currentUser;
  if (!user) return false;
  await user.reload();
  await user.getIdToken(true);
  return !!ensureAuth().currentUser?.emailVerified;
}

/** Fresh ID token (Firebase refreshes it hourly), or null when signed out. */
export async function platformIdToken(): Promise<string | null> {
  const u = ensureAuth().currentUser;
  return u ? u.getIdToken() : null;
}

// --- two-factor sign-in --------------------------------------------------
// An account with a second factor enrolled (in the Lambforge console:
// Profile -> Security) does not sign in with a password or Google alone:
// Firebase answers `auth/multi-factor-auth-required` and hands over a
// resolver. The sign-in card then asks for the code and finishes here.

/** A second factor the account has enrolled. */
export interface SecondFactor {
  /** Its position among the account's factors - what the calls below take. */
  index: number;
  kind: 'totp' | 'phone';
  /** The name the user gave it, or the masked phone number. */
  label: string;
}

/**
 * The resolver of a challenge. ALWAYS rebuilt from the original error (the
 * caller keeps it with its form): nothing about a pending sign-in lives in
 * this module, so a re-evaluated module (hot reload) or a second tab can not
 * lose it.
 */
const resolverOf = (challenge: unknown): MultiFactorResolver =>
  getMultiFactorResolver(ensureAuth(), challenge as MultiFactorError);

export const isSecondFactorRequired = (error: unknown): boolean =>
  (error as { code?: string })?.code === 'auth/multi-factor-auth-required';

/**
 * The factors to choose from when `error` is "a second factor is required" -
 * an empty list for any other error.
 */
export function secondFactors(error: unknown): SecondFactor[] {
  if (!isSecondFactorRequired(error)) return [];
  return resolverOf(error).hints.map((hint, index) => ({
    index,
    kind: hint.factorId === 'phone' ? 'phone' : 'totp',
    label:
      hint.displayName ||
      (hint as { phoneNumber?: string }).phoneNumber ||
      hint.factorId,
  }));
}

let recaptcha: RecaptchaVerifier | null = null;

/**
 * Phone factor: send the SMS; answers its verification id (the caller hands
 * it back with the code). Firebase insists on a reCAPTCHA; it is invisible
 * and lives in a container on `document.body` (it can not render inside a
 * shadow root).
 */
export async function sendSecondFactorCode(
  challenge: unknown,
  index: number,
): Promise<string> {
  const { hints, session } = resolverOf(challenge);
  let container = document.getElementById('second-factor-recaptcha');
  if (!container) {
    container = document.createElement('div');
    container.id = 'second-factor-recaptcha';
    document.body.appendChild(container);
  }
  recaptcha?.clear();
  recaptcha = new RecaptchaVerifier(ensureAuth(), container, {
    size: 'invisible',
  });
  return new PhoneAuthProvider(ensureAuth()).verifyPhoneNumber(
    { multiFactorHint: hints[index], session },
    recaptcha,
  );
}

/**
 * Finish the sign-in with the code of the authenticator app, or of the SMS
 * (`verificationId` = what `sendSecondFactorCode` answered).
 */
export async function verifySecondFactor(
  challenge: unknown,
  index: number,
  code: string,
  verificationId = '',
): Promise<void> {
  const resolver = resolverOf(challenge);
  const hint = resolver.hints[index];
  const assertion =
    hint.factorId === 'phone'
      ? PhoneMultiFactorGenerator.assertion(
          PhoneAuthProvider.credential(verificationId, code),
        )
      : TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code);
  await resolver.resolveSignIn(assertion);
}

/**
 * A sign-in error as a key of the dictionary (`sign-in.error.*`), or '' for
 * one we have no sentence for (its own message is shown then).
 */
export function signInProblem(e: unknown): string {
  switch ((e as { code?: string })?.code ?? '') {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'sign-in.error.popup-closed';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'sign-in.error.credentials';
    case 'auth/too-many-requests':
      return 'sign-in.error.too-many';
    case 'auth/network-request-failed':
      return 'sign-in.error.network';
    case 'auth/unauthorized-domain':
      return 'sign-in.error.domain';
    case 'auth/invalid-verification-code':
    case 'auth/request-contains-an-invalid-argument':
    case 'auth/missing-code':
      return 'sign-in.error.code';
    case 'auth/code-expired':
      return 'sign-in.error.code-expired';
    case 'auth/invalid-verification-id':
    case 'auth/user-token-expired':
    case 'auth/invalid-multi-factor-session':
    case 'auth/missing-multi-factor-session':
      return 'sign-in.error.session-expired';
    default:
      return '';
  }
}

/** The error's own text, for the ones `signInProblem` does not know. */
export const signInMessage = (e: unknown): string =>
  (e as Error)?.message?.replace(/^Firebase:\s*/, '') || '';

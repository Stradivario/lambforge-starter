import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement } from '@rxdi/lit-html';
import { BehaviorSubject, EMPTY, Observable } from 'rxjs';
import { catchError, finalize, switchMap, tap } from 'rxjs/operators';

import { SessionService } from '@core/session';
import { theme } from '@shared/styles';

interface SignInState {
  busy: 'google' | 'email' | null;
  error: string;
}

type Deps = [SessionService];

/**
 * The sign-in card: Google, or email + password (Firebase, through
 * `SessionService`). It only starts the sign-in - the session's `viewer$`
 * changes when it succeeds, and whoever shows this card re-renders.
 *
 * Usage: <sign-in-card></sign-in-card>
 */
@Component<SignInState, Deps, SignInComponent>({
  Settings: {
    selector: 'sign-in-card',
    styles: [
      theme,
      css`
        :host {
          display: block;
          width: min(380px, 100%);
          margin: 0 auto;
        }
        h2 {
          margin: 0 0 4px;
          font-size: 20px;
        }
        form {
          display: grid;
          gap: 12px;
        }
        .or {
          text-align: center;
          margin: 14px 0;
          font-size: 12px;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          color: var(--muted);
        }
        .btn {
          width: 100%;
        }
        .error {
          margin-top: 14px;
        }
      `,
    ],
  },
  Providers: DefineDependencies(SessionService)(Container),
  State(this: SignInComponent) {
    return this.state$;
  },
  Render: ([session]) =>
    function (this: SignInComponent, s: SignInState) {
      return html`<section class="card" data-testid="sign-in">
        <h2>Sign in</h2>
        <p class="muted">Use your account to continue.</p>
        <button
          class="btn"
          data-testid="sign-in-google"
          ?disabled=${!!s.busy}
          @click=${() => this.google()([session])}
        >
          Continue with Google
        </button>
        <div class="or">or</div>
        <form @submit=${(e: Event) => this.email(e)([session])}>
          <label class="field"
            >Email
            <input
              name="email"
              type="email"
              autocomplete="username"
              data-testid="sign-in-email"
          /></label>
          <label class="field"
            >Password
            <input
              name="password"
              type="password"
              autocomplete="current-password"
              data-testid="sign-in-password"
          /></label>
          <button
            class="btn primary"
            type="submit"
            data-testid="sign-in-submit"
            ?disabled=${!!s.busy}
          >
            Sign in
          </button>
        </form>
        ${
          s.error
            ? html`<p class="error" role="alert" data-testid="sign-in-error">
                ${s.error}
              </p>`
            : ''
        }
      </section>`;
    },
})
export class SignInComponent extends LitElement {
  /** Local UI state as a stream (never read fields inside `State`). */
  state$ = new BehaviorSubject<SignInState>({ busy: null, error: '' });

  google(): Reader<Deps, void> {
    return ([session]) =>
      this.run('google', session, session.signInWithGoogle());
  }

  email(e: Event): Reader<Deps, void> {
    return ([session]) => {
      e.preventDefault();
      const form = e.target as HTMLFormElement;
      const email = (
        form.elements.namedItem('email') as HTMLInputElement
      ).value.trim();
      const password = (form.elements.namedItem('password') as HTMLInputElement)
        .value;
      if (!email || !password) {
        this.state$.next({
          busy: null,
          error: 'Enter your email and password.',
        });
        return;
      }
      this.run('email', session, session.signInWithEmail(email, password));
    };
  }

  private run(
    busy: 'google' | 'email',
    session: SessionService,
    signIn$: Observable<void>,
  ): void {
    this.state$.next({ busy, error: '' });
    signIn$
      .pipe(
        catchError((e) =>
          session.message(e).pipe(
            tap((error) => this.state$.next({ busy: null, error })),
            switchMap(() => EMPTY),
          ),
        ),
        finalize(() => {
          if (this.state$.value.busy) {
            this.state$.next({ ...this.state$.value, busy: null });
          }
        }),
      )
      .subscribe();
  }
}

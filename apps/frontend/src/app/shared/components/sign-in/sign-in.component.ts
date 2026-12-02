import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement } from '@rxdi/lit-html';
import type { Lang } from '@starter/shared';
import { LANGS } from '@starter/shared';
import { BehaviorSubject, combineLatest, EMPTY, Observable } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { AppStore, setLang } from '@core/app';
import { TextKey, translate } from '@core/i18n';
import { SecondFactor, SessionService } from '@core/session';
import { icon, logo } from '@shared/icons';
import { theme } from '@shared/styles';

import { ENVIRONMENT } from '../../../environment';

interface SignInState {
  busy: boolean;
  /** Why it failed: a dictionary key, or the error's own text. */
  problem: { key: string; message: string } | null;
  /**
   * The account has a second step: the factors to choose from. null = the
   * first step (password / Google).
   */
  factors: SecondFactor[] | null;
  /** The factor being verified (`index`), or null while choosing. */
  factor: number | null;
  /**
   * The error the first step failed with: Firebase's handle of the pending
   * sign-in. Kept HERE, with the form - the second step is resolved from it.
   */
  challenge: unknown;
  /** Phone: the id of the SMS that was sent. */
  verificationId: string;
}

type Model = SignInState & { lang: Lang };
type Deps = [SessionService, AppStore];

const START: SignInState = {
  busy: false,
  problem: null,
  factors: null,
  factor: null,
  challenge: null,
  verificationId: '',
};

/** What the app gives, on the cover: a number + one line each. */
const COVER: { day: string; key: TextKey }[] = [
  { day: '01', key: 'sign-in.line.live' },
  { day: '02', key: 'sign-in.line.notify' },
  { day: '03', key: 'sign-in.line.languages' },
  { day: '04', key: 'sign-in.line.install' },
];

/**
 * The sign-in page: the cover of the ledger on one side, the form on the
 * other. Google, or email + password - the Lambforge account (Firebase,
 * through `SessionService`).
 *
 * TWO-STEP: an account with a second factor (authenticator app or SMS) does
 * not sign in with the first step alone. The first step then "fails" with
 * the list of the account's factors, and the card asks for the code.
 *
 * It only signs in - the session's `me$` changes when it succeeds, and the
 * shell re-renders.
 *
 * Usage: <sign-in-card></sign-in-card>
 */
@Component<Model, Deps, SignInComponent>({
  Settings: {
    selector: 'sign-in-card',
    styles: [
      theme,
      css`
        :host {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
          min-height: 100vh;
        }
        .cover {
          display: flex;
          flex-direction: column;
          gap: 28px;
          padding: 44px 56px;
          background: var(--sidebar-bg);
          color: var(--sidebar-text);
          border-right: 3px double var(--sidebar-border);
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 11px;
          font-family: var(--font-display);
          font-size: 20px;
          font-weight: 700;
        }
        .mark {
          display: grid;
          place-items: center;
          width: 34px;
          height: 34px;
          border-radius: 9px 9px 2px 9px;
          background: var(--primary);
          color: var(--text-on-primary);
        }
        .cover h1 {
          margin-top: auto;
          max-width: 13ch;
          color: var(--sidebar-active-text);
          font-size: clamp(34px, 4.4vw, 56px);
          line-height: 1.04;
        }
        .cover .eyebrow {
          margin-bottom: -14px;
        }
        .lines {
          display: grid;
          max-width: 420px;
          border-top: 1px solid var(--sidebar-border);
        }
        .lines div {
          display: grid;
          grid-template-columns: 44px 1fr 16px;
          align-items: center;
          padding: 11px 0;
          border-bottom: 1px solid var(--sidebar-border);
        }
        .lines b {
          font-family: var(--font-mono);
          font-size: 17px;
          color: var(--accent);
        }
        .lines .icon {
          color: var(--sidebar-muted);
        }
        .note {
          max-width: 40ch;
          color: var(--sidebar-muted);
        }
        .side {
          display: flex;
          flex-direction: column;
          padding: 24px 28px 48px;
          background: var(--surface-base);
        }
        .top {
          display: flex;
          justify-content: flex-end;
        }
        .langs {
          display: inline-flex;
          border: 1px solid var(--border-default);
          border-radius: var(--radius-md);
          overflow: hidden;
        }
        .langs button {
          padding: 6px 9px;
          border: 0;
          background: var(--surface-panel);
          color: var(--text-muted);
          font-family: var(--font-mono);
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
        }
        .langs button.current {
          background: var(--primary);
          color: var(--text-on-primary);
        }
        .form {
          width: min(380px, 100%);
          margin: auto;
        }
        .form h2 {
          font-size: 28px;
        }
        .lead {
          margin: 6px 0 22px;
          color: var(--text-muted);
        }
        form {
          display: grid;
          gap: 12px;
        }
        .or {
          display: flex;
          align-items: center;
          gap: 12px;
          margin: 16px 0;
          font-family: var(--font-mono);
          font-size: 10.5px;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          color: var(--text-muted);
        }
        .or::before,
        .or::after {
          content: '';
          flex: 1;
          height: 1px;
          background: var(--border-default);
        }
        .btn {
          width: 100%;
          min-height: 42px;
        }
        .error {
          margin-top: 14px;
        }
        .code {
          font-family: var(--font-mono);
          font-size: 22px;
          letter-spacing: 0.4em;
          text-align: center;
        }
        .factor {
          justify-content: flex-start;
        }
        .links {
          display: grid;
          gap: 4px;
          margin-top: 10px;
        }
        @media (max-width: 860px) {
          :host {
            grid-template-columns: 1fr;
            min-height: 100vh;
          }
          .cover {
            padding: 24px 22px;
            gap: 14px;
          }
          .cover h1 {
            margin-top: 6px;
            font-size: 30px;
            max-width: none;
          }
          .cover .eyebrow {
            margin-bottom: -6px;
          }
          .lines,
          .note {
            display: none;
          }
          .side {
            padding: 18px 20px 40px;
          }
          .form {
            margin: 18px auto 0;
          }
        }
      `,
    ],
  },
  Providers: DefineDependencies(SessionService, AppStore)(Container),
  State(this: SignInComponent, [, app]): Observable<Model> {
    return combineLatest([this.state$, app.lang$]).pipe(
      map(([state, lang]) => ({ ...state, lang })),
    );
  },
  Render: ([session, app]) =>
    function (this: SignInComponent, s: Model) {
      const t = translate(s.lang);
      const error = s.problem
        ? s.problem.key
          ? t(s.problem.key as TextKey)
          : s.problem.message || t('sign-in.error.unknown')
        : '';
      const failed = error
        ? html`<p class="error" role="alert" data-testid="sign-in-error">
            ${error}
          </p>`
        : '';
      const factor =
        s.factor === null
          ? null
          : (s.factors?.find((f) => f.index === s.factor) ?? null);

      const firstStep = () =>
        html`<h2>${t('sign-in.title')}</h2>
          <p class="lead">${t('sign-in.lead')}</p>
          <button
            class="btn"
            data-testid="sign-in-google"
            ?disabled=${s.busy}
            @click=${() => this.google()([session])}
          >
            ${t('sign-in.google')}
          </button>
          <div class="or">${t('sign-in.or')}</div>
          <form @submit=${(e: Event) => this.email(e)([session])}>
            <label class="field"
              >${t('sign-in.email')}
              <input
                class="input"
                name="email"
                type="email"
                autocomplete="username"
                data-testid="sign-in-email"
            /></label>
            <label class="field"
              >${t('sign-in.password')}
              <input
                class="input"
                name="password"
                type="password"
                autocomplete="current-password"
                data-testid="sign-in-password"
            /></label>
            <button
              class="btn primary"
              type="submit"
              data-testid="sign-in-submit"
              ?disabled=${s.busy}
            >
              ${t('sign-in.submit')}
            </button>
          </form>
          ${failed}`;

      const chooseFactor = () =>
        html`<h2>${t('two-factor.title')}</h2>
          <p class="lead">${t('two-factor.choose')}</p>
          <form data-testid="two-factor-choose">
            ${(s.factors ?? []).map(
              (f) =>
                html`<button
                  class="btn factor"
                  type="button"
                  data-testid="two-factor-option"
                  ?disabled=${s.busy}
                  @click=${() => this.choose(f)([session])}
                >
                  ${icon(f.kind === 'phone' ? 'send' : 'lock', 16)}
                  ${t(`two-factor.${f.kind}`)} · ${f.label}
                </button>`,
            )}
          </form>
          ${failed}
          <div class="links">
            <button
              class="btn ghost small"
              type="button"
              data-testid="two-factor-cancel"
              @click=${() => this.cancel()}
            >
              ${t('two-factor.cancel')}
            </button>
          </div>`;

      const enterCode = (f: SecondFactor) =>
        html`<h2>${t('two-factor.title')}</h2>
          <p class="lead">
            ${
              f.kind === 'phone'
                ? t('two-factor.phone.hint', { label: f.label })
                : t('two-factor.totp.hint')
            }
          </p>
          <form
            data-testid="two-factor"
            @submit=${(e: Event) => this.verify(e, f)([session])}
          >
            <label class="field"
              >${t('two-factor.code')}
              <input
                class="input code"
                name="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="6"
                autofocus
                data-testid="two-factor-code"
            /></label>
            <button
              class="btn primary"
              type="submit"
              data-testid="two-factor-verify"
              ?disabled=${s.busy}
            >
              ${t('two-factor.verify')}
            </button>
          </form>
          ${failed}
          <div class="links">
            ${
              f.kind === 'phone'
                ? html`<button
                    class="btn ghost small"
                    type="button"
                    data-testid="two-factor-resend"
                    ?disabled=${s.busy}
                    @click=${() => this.choose(f)([session])}
                  >
                    ${t('two-factor.resend')}
                  </button>`
                : ''
            }
            ${
              (s.factors ?? []).length > 1
                ? html`<button
                    class="btn ghost small"
                    type="button"
                    @click=${() => this.other()}
                  >
                    ${t('two-factor.other')}
                  </button>`
                : ''
            }
            <button
              class="btn ghost small"
              type="button"
              data-testid="two-factor-cancel"
              @click=${() => this.cancel()}
            >
              ${t('two-factor.cancel')}
            </button>
          </div>`;

      return html`<section class="cover">
          <div class="brand">
            ${
              ENVIRONMENT.APP_LOGO_URL
                ? html`<img
                    src=${ENVIRONMENT.APP_LOGO_URL}
                    alt=${ENVIRONMENT.APP_NAME}
                    style="max-height:32px"
                  />`
                : html`${logo(36)}
                    <span data-testid="brand">${ENVIRONMENT.APP_NAME}</span>`
            }
          </div>
          <span class="eyebrow">${t('sign-in.eyebrow')}</span>
          <h1>${ENVIRONMENT.APP_TAGLINE || t('sign-in.headline')}</h1>
          <div class="lines" aria-hidden="true">
            ${COVER.map(
              (line) =>
                html`<div>
                  <b>${line.day}</b><span>${t(line.key)}</span>${icon(
                    'check',
                    15,
                  )}
                </div>`,
            )}
          </div>
          <p class="note">${t('sign-in.line.note')}</p>
        </section>
        <section class="side">
          <div class="top">
            <div class="langs" data-testid="languages">
              ${LANGS.map(
                (lang) =>
                  html`<button
                    class=${s.lang === lang ? 'current' : ''}
                    data-testid="lang-${lang}"
                    @click=${() => app.dispatch(setLang(lang))}
                  >
                    ${lang.toUpperCase()}
                  </button>`,
              )}
            </div>
          </div>
          <div class="form" data-testid="sign-in">
            ${
              !s.factors
                ? firstStep()
                : factor
                  ? enterCode(factor)
                  : chooseFactor()
            }
          </div>
        </section>`;
    },
})
export class SignInComponent extends LitElement {
  /** Local UI state as a stream (never read fields inside `State`). */
  state$ = new BehaviorSubject<SignInState>(START);

  private set(patch: Partial<SignInState>): void {
    this.state$.next({ ...this.state$.value, ...patch });
  }

  google(): Reader<[SessionService], void> {
    return ([session]) => this.firstStep(session, session.signInWithGoogle());
  }

  email(e: Event): Reader<[SessionService], void> {
    return ([session]) => {
      e.preventDefault();
      const form = e.target as HTMLFormElement;
      const email = (
        form.elements.namedItem('email') as HTMLInputElement
      ).value.trim();
      const password = (form.elements.namedItem('password') as HTMLInputElement)
        .value;
      if (!email || !password) {
        this.set({ problem: { key: 'sign-in.missing', message: '' } });
        return;
      }
      this.firstStep(session, session.signInWithEmail(email, password));
    };
  }

  /**
   * Password / Google. An account with a second factor "fails" here with the
   * list of its factors: that opens the second step instead of an error.
   */
  private firstStep(session: SessionService, signIn$: Observable<void>): void {
    this.set({ busy: true, problem: null });
    signIn$
      .pipe(
        catchError((e) =>
          session.secondFactors(e).pipe(
            switchMap((factors) => {
              if (!factors.length) return this.fail(session, e);
              this.set({ busy: false, factors, factor: null, challenge: e });
              // one factor: nothing to choose
              if (factors.length === 1) this.choose(factors[0])([session]);
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe({ complete: () => this.done() });
  }

  /** Pick a factor; a phone gets its SMS now. */
  choose(factor: SecondFactor): Reader<[SessionService], void> {
    return ([session]) => {
      const { challenge } = this.state$.value;
      this.set({
        busy: factor.kind === 'phone',
        problem: null,
        factor: factor.index,
        verificationId: '',
      });
      if (factor.kind !== 'phone') return;
      session
        .sendSecondFactorCode(challenge, factor.index)
        .pipe(
          tap((verificationId) => this.set({ busy: false, verificationId })),
          catchError((e) => this.fail(session, e)),
        )
        .subscribe();
    };
  }

  verify(e: Event, factor: SecondFactor): Reader<[SessionService], void> {
    return ([session]) => {
      e.preventDefault();
      // one attempt at a time: a second submit must not race the first
      if (this.state$.value.busy) return;
      const code = (
        (e.target as HTMLFormElement).elements.namedItem(
          'code',
        ) as HTMLInputElement
      ).value.replace(/\s+/g, '');
      if (!/^\d{6}$/.test(code)) {
        this.set({ problem: { key: 'sign-in.error.code', message: '' } });
        return;
      }
      const { challenge, verificationId } = this.state$.value;
      this.set({ busy: true, problem: null });
      session
        .verifySecondFactor(challenge, factor.index, code, verificationId)
        // success: the session's `me$` takes over and this card goes away
        .pipe(catchError((error) => this.fail(session, error)))
        .subscribe();
    };
  }

  /** Back to the list of factors. */
  other(): void {
    this.set({ factor: null, problem: null });
  }

  /** Back to the first step. */
  cancel(): void {
    this.state$.next(START);
  }

  private done(): void {
    if (this.state$.value.busy) this.set({ busy: false });
  }

  private fail(session: SessionService, e: unknown): Observable<never> {
    return session.problem(e).pipe(
      tap((problem) => this.set({ busy: false, problem })),
      switchMap(() => EMPTY),
    );
  }
}

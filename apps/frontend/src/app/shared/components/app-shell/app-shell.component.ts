import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement, property } from '@rxdi/lit-html';
import { Observable } from 'rxjs';
import { map, startWith } from 'rxjs/operators';

import { isSignedIn, SessionService } from '@core/session';
import type { IViewer } from '@introspection/index';
import { theme } from '@shared/styles';

import { ENVIRONMENT } from '../../../environment';

interface ShellState {
  /** null until the API said who we are. */
  viewer: IViewer | null;
}

type Deps = [SessionService];

/**
 * The frame of every page: header (brand, navigation, who is signed in) and
 * the page in `<slot>`. With `protected`, a guest gets the sign-in card
 * instead of the page - the API refuses a guest anyway (permission maps);
 * this is only the UI of it.
 *
 * Usage: <app-shell protected> ...page... </app-shell>
 */
@Component<ShellState, Deps, AppShellComponent>({
  Settings: {
    selector: 'app-shell',
    styles: [
      theme,
      css`
        :host {
          display: block;
          min-height: 100vh;
          background: var(--bg);
        }
        header {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 12px 20px;
          background: var(--surface);
          border-bottom: 1px solid var(--border);
        }
        .brand {
          font-weight: 800;
          color: var(--text);
          text-decoration: none;
          white-space: nowrap;
        }
        nav {
          display: flex;
          gap: 4px;
          flex: 1;
        }
        nav a {
          padding: 6px 10px;
          border-radius: 8px;
          color: var(--muted);
          text-decoration: none;
          font-weight: 600;
        }
        nav a:hover,
        nav a.active {
          color: var(--text);
          background: var(--surface-2);
        }
        .me {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }
        .me span {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          max-width: 34vw;
        }
        .me img {
          width: 28px;
          height: 28px;
          border-radius: 50%;
        }
        main {
          max-width: 860px;
          margin: 0 auto;
          padding: 28px 20px 60px;
        }
        .checking {
          text-align: center;
          padding: 60px 0;
        }
        @media (max-width: 560px) {
          header {
            flex-wrap: wrap;
            gap: 8px 12px;
          }
          nav {
            order: 3;
            flex-basis: 100%;
          }
          .me {
            margin-left: auto;
          }
        }
      `,
    ],
  },
  Providers: DefineDependencies(SessionService)(Container),
  State(this: AppShellComponent, [session]): Observable<ShellState> {
    return session.viewer$.pipe(
      map((viewer): ShellState => ({ viewer })),
      startWith<ShellState>({ viewer: null }),
    );
  },
  Render: ([session]) =>
    function (this: AppShellComponent, { viewer }: ShellState) {
      const signedIn = !!viewer && isSignedIn(viewer);
      const link = (path: string, label: string) =>
        html`<a
          href=${path}
          class=${location.pathname === path ? 'active' : ''}
          data-testid="nav-${label.toLowerCase()}"
          >${label}</a
        >`;
      return html`<header>
          <a class="brand" href="/">${ENVIRONMENT.APP_NAME}</a>
          <nav>${link('/', 'Home')} ${link('/notes', 'Notes')}</nav>
          ${
            signedIn
              ? html`<div class="me" data-testid="viewer">
                  ${
                    viewer.picture
                      ? html`<img src=${viewer.picture} alt="" />`
                      : ''
                  }
                  <span title=${viewer.email ?? ''}
                    >${viewer.name || viewer.email || 'Signed in'}</span
                  >
                  <button
                    class="btn small"
                    data-testid="sign-out"
                    @click=${() => this.signOut()([session])}
                  >
                    Sign out
                  </button>
                </div>`
              : ''
          }
        </header>
        <main>
          ${
            !viewer
              ? html`<p class="checking muted" data-testid="checking">
                  Checking your session…
                </p>`
              : this.protected && !signedIn
                ? html`<sign-in-card></sign-in-card>`
                : html`<slot></slot>`
          }
        </main>`;
    },
})
export class AppShellComponent extends LitElement {
  /** Guests see the sign-in card instead of the page. */
  @property({ type: Boolean })
  protected = false;

  signOut(): Reader<Deps, void> {
    return ([session]) => {
      session.signOut().subscribe();
    };
  }
}

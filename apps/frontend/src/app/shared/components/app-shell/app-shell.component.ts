import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement, property } from '@rxdi/lit-html';
import { formatDate, LANGS, notificationText } from '@starter/shared';
import { Observable } from 'rxjs';

import {
  AppAction,
  appStarted,
  AppState,
  AppStore,
  markAllNotificationsRead,
  markNotificationRead,
  Menu,
  setLang,
  setTheme,
  signOut,
  toggleMenu,
  userContext,
} from '@core/app';
import { Translate, translate } from '@core/i18n';
import { isCurrent, mayOpen, PAGES, PATHS } from '@core/navigation';
import { isSignedIn } from '@core/session';
import { availableThemes } from '@core/theme';
import { icon, IconName, logo } from '@shared/icons';
import { theme } from '@shared/styles';

import { ENVIRONMENT } from '../../../environment';

type Deps = [AppStore];

/**
 * The frame of every page: the sidebar (brand, navigation), the top bar
 * (language, inbox, the account menu with theme and sign-out) and the page
 * in `<slot>`.
 *
 *   <app-shell>                 a public page
 *   <app-shell protected>       signed-in people. The route's guard already
 *                               sent a guest to /sign-in; this is the
 *                               fallback for a sign-out while on the page
 *                               (the sign-in card in place) - and what the
 *                               /sign-in page itself shows
 *
 * WHO may open a page is not decided here: the route says it
 * (`canActivate: SignedInGuard` / `AdminGuard` in app.module.ts, which also
 * wait until the token is ready) and the sidebar lists only
 * the pages of `PAGES` the person may open. A multi-tenant app adds its
 * workspace switcher to the top bar (skill `multi-tenancy`).
 */
/** The push hint was answered in this browser (never shown again). */
export const PUSH_HINT_KEY = 'push-hint-dismissed';

@Component<AppState, Deps, AppShellComponent>({
  Settings: {
    selector: 'app-shell',
    styles: [
      theme,
      css`
        :host {
          display: grid;
          grid-template-columns: 236px minmax(0, 1fr);
          min-height: 100vh;
          background: var(--surface-base);
        }
        :host([bare]) {
          display: block;
        }
        aside {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 20px 14px 16px;
          background: var(--sidebar-bg);
          color: var(--sidebar-text);
          /* the margin line of a ledger page */
          border-right: 3px double var(--sidebar-border);
          position: sticky;
          top: 0;
          height: 100vh;
          overflow-y: auto;
        }
        .brand {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 2px 8px 22px;
          color: inherit;
          font-family: var(--font-display);
          font-weight: 700;
          font-size: 17px;
          text-decoration: none;
          letter-spacing: -0.02em;
        }
        header .brand {
          color: var(--text-main);
        }
        /* a long name stays on one line: the sidebar never shifts */
        .brand span {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          min-width: 0;
        }
        .brand img {
          max-height: 30px;
          max-width: 150px;
        }
        .mark {
          display: grid;
          place-items: center;
          width: 32px;
          height: 32px;
          border-radius: 9px;
          background: var(--primary);
          color: var(--text-on-primary);
          font-size: 17px;
          /* a stamped seal: one corner cut */
          border-bottom-right-radius: 2px;
        }
        nav {
          display: grid;
          gap: 2px;
        }
        nav a {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 9px 10px;
          border-radius: var(--radius-md);
          color: var(--sidebar-muted);
          font-weight: 500;
          text-decoration: none;
          transition:
            background 0.12s,
            color 0.12s;
        }
        nav a:hover {
          color: var(--sidebar-text);
          background: var(--sidebar-active-bg);
        }
        nav a.active {
          color: var(--sidebar-active-text);
          background: var(--sidebar-active-bg);
          font-weight: 600;
          box-shadow: inset 3px 0 0 var(--accent);
        }
        .foot {
          margin-top: auto;
          padding: 14px 10px 0;
          font-family: var(--font-mono);
          font-size: 10.5px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--sidebar-muted);
        }
        .column {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        header {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 28px;
          background: color-mix(in srgb, var(--surface-base) 88%, transparent);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          border-bottom: 1px solid var(--border-default);
          position: sticky;
          top: 0;
          z-index: 20;
        }
        .menu-button {
          display: none;
        }
        main {
          width: 100%;
          max-width: 1200px;
          margin: 0 auto;
          padding: 30px 28px 72px;
        }
        .center {
          max-width: 480px;
          margin: 6vh auto 0;
        }
        :host([bare]) main.wide {
          max-width: none;
          padding: 0;
        }
        .checking {
          text-align: center;
          padding: 80px 0;
          color: var(--text-muted);
        }
        .dropdown {
          position: relative;
        }
        .panel {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          z-index: 40;
          min-width: 240px;
          max-width: min(380px, 92vw);
          padding: 6px;
          background: var(--surface-floating);
          border: 1px solid var(--border-default);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-lg);
        }
        .panel.left {
          left: 0;
          right: auto;
        }
        .panel h3 {
          padding: 6px 10px;
          font-size: 11.5px;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--text-muted);
        }
        .item {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 8px 10px;
          border: 0;
          border-radius: var(--radius-md);
          background: none;
          color: var(--text-main);
          text-align: left;
          text-decoration: none;
          cursor: pointer;
        }
        .item:hover {
          background: var(--nav-hover-bg);
        }
        .item.current {
          color: var(--primary);
          font-weight: 700;
        }
        .item small {
          display: block;
          color: var(--text-muted);
        }
        /* the click-catcher behind an open menu: its menu is a data attribute,
           never a class - a class like "bell" would pick up that button's
           rules (position: relative) and drop it into the grid */
        .backdrop {
          position: fixed;
          inset: 0;
          z-index: 15;
        }
        header .btn.icon-only,
        header .dropdown:last-child {
          flex: none;
        }
        .push-hint {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
          margin: 0 0 16px;
          padding: 10px 14px;
          border: 1px solid var(--border-default);
          border-radius: var(--radius-md);
          background: var(--surface-raised);
          color: var(--text-main);
        }
        .push-hint span {
          flex: 1;
          min-width: 200px;
        }
        .bell {
          position: relative;
        }
        .count {
          position: absolute;
          top: -5px;
          right: -5px;
          min-width: 17px;
          height: 17px;
          padding: 0 4px;
          border-radius: var(--radius-full);
          background: var(--danger);
          color: var(--text-on-primary);
          font-size: 10.5px;
          font-weight: 700;
          line-height: 17px;
          text-align: center;
        }
        .notification {
          align-items: flex-start;
        }
        .notification.unread strong::before {
          content: '';
          display: inline-block;
          width: 7px;
          height: 7px;
          margin-right: 7px;
          border-radius: 50%;
          background: var(--primary);
          vertical-align: middle;
        }
        .avatar {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          background: var(--surface-mid);
          color: var(--text-main);
          font-weight: 700;
          object-fit: cover;
        }
        .swatches {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          padding: 4px 10px 8px;
        }
        .swatch {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 8px 4px 5px;
          border-radius: var(--radius-full);
          border: 1px solid var(--border-default);
          background: var(--surface-panel);
          color: var(--text-body);
          font-size: 12px;
          cursor: pointer;
        }
        .swatch.current {
          border-color: var(--primary);
          color: var(--primary);
          font-weight: 700;
        }
        .swatch i {
          width: 16px;
          height: 16px;
          border-radius: 50%;
          border: 1px solid var(--border-default);
        }
        .langs {
          flex: none;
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
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }
        .langs button.current {
          background: var(--primary);
          color: var(--text-on-primary);
        }
        @media (max-width: 900px) {
          :host {
            display: block;
          }
          aside {
            position: fixed;
            z-index: 50;
            width: 260px;
            transform: translateX(-100%);
            transition: transform 0.18s ease;
            box-shadow: var(--shadow-lg);
          }
          aside.open {
            transform: none;
          }
          .menu-button {
            display: inline-flex;
          }
          header {
            padding: 10px 12px;
          }
          main {
            padding: 16px 12px 56px;
          }
          .backdrop[data-menu='nav'] {
            z-index: 45;
            background: rgba(0, 0, 0, 0.35);
          }
          .name,
          header > .badge {
            display: none;
          }
          header {
            gap: 6px;
          }
        }
      `,
    ],
  },
  Providers: DefineDependencies(AppStore)(Container),
  State(this: AppShellComponent, [app]): Observable<AppState> {
    app.dispatch(appStarted());
    return app.state$;
  },
  Render: ([app]) =>
    function (this: AppShellComponent, s: AppState) {
      const t = translate(s.lang);
      const act = (action: AppAction) => () => this.act(action)([app]);
      const signedIn = isSignedIn(s.me);
      const user = userContext(s);
      const menu = (name: Menu) => s.menu === name;

      // --- what the page area shows ---
      const page = () => {
        if (!s.me) {
          return html`<p class="checking" data-testid="checking">
            ${t('shell.checking')}
          </p>`;
        }
        if (!this.protected) return html`<slot></slot>`;
        if (!signedIn) return html`<sign-in-card></sign-in-card>`;
        return html`<slot></slot>`;
      };

      // A guest gets the bare page: nothing to navigate yet.
      if (!signedIn || !user) {
        this.toggleAttribute('bare', true);
        // The sign-in page is a full screen of its own (it has the brand
        // and the language switch).
        if (s.me && this.protected) {
          return html`<main class="wide">${page()}</main>`;
        }
        return html`<header>
            <a class="brand" href=${PATHS.todos} style="padding:0"
              >${this.brand()}</a
            >
            <span class="spacer"></span>
            ${this.languages(s, app)}
          </header>
          <main>${page()}</main>`;
      }
      this.toggleAttribute('bare', false);

      const viewer = s.me!.viewer;
      return html`${
          s.menu
            ? html`<div
                class="backdrop"
                data-menu=${s.menu}
                data-testid="backdrop"
                @click=${act(toggleMenu(s.menu))}
              ></div>`
            : ''
        }
        <aside class=${menu('nav') ? 'open' : ''}>
          <a class="brand" href=${PATHS.todos}>${this.brand()}</a>
          <nav data-testid="nav">
            ${PAGES.filter((p) => p.nav && mayOpen(p.access, user.isAdmin)).map(
              (p) =>
                html`<a
                  href=${p.path}
                  class=${isCurrent(p.path, location.pathname) ? 'active' : ''}
                  data-testid="nav-${p.path.slice(1) || 'todos'}"
                  >${icon(p.icon as IconName)} ${t(p.key)}</a
                >`,
            )}
          </nav>
          <div class="foot">${ENVIRONMENT.APP_TAGLINE}</div>
        </aside>
        <div class="column">
          <header>
            <button
              class="btn icon-only ghost menu-button"
              aria-label=${t('shell.menu')}
              data-testid="menu-button"
              @click=${act(toggleMenu('nav'))}
            >
              ${icon('menu')}
            </button>
            <span class="spacer"></span>
            ${this.languages(s, app)} ${this.bell(s, app)}
            <div class="dropdown">
              <button
                class="btn ghost"
                style="padding:3px 6px"
                data-testid="viewer"
                title=${viewer.email ?? ''}
                @click=${act(toggleMenu('user'))}
              >
                ${
                  viewer.picture
                    ? html`<img class="avatar" src=${viewer.picture} alt="" />`
                    : html`<span class="avatar"
                        >${(viewer.name || viewer.email || '?')
                          .slice(0, 1)
                          .toUpperCase()}</span
                      >`
                }
                <span class="name">${viewer.name || viewer.email}</span>
              </button>
              ${
                menu('user')
                  ? html`<div class="panel" data-testid="user-menu">
                      <div class="item" style="cursor:default">
                        <span
                          >${viewer.name || viewer.email}
                          <small>${viewer.email}</small></span
                        >
                      </div>
                      <a
                        class="item"
                        href=${PATHS.profile}
                        data-testid="profile-link"
                        @click=${act(toggleMenu('user'))}
                      >
                        ${icon('settings', 16)} ${t('nav.profile')}
                      </a>
                      ${
                        viewer.role === 'ADMIN'
                          ? html`<a
                              class="item"
                              href=${PATHS.admin}
                              data-testid="admin-link"
                              @click=${act(toggleMenu('user'))}
                            >
                              ${icon('admin', 16)} ${t('nav.admin')}
                            </a>`
                          : ''
                      }
                      <h3>${t('shell.theme')}</h3>
                      <div class="swatches">
                        ${availableThemes().map(
                          (option) =>
                            html`<button
                              class="swatch ${
                                option.id === s.theme ? 'current' : ''
                              }"
                              data-testid="theme-${option.id}"
                              @click=${act(setTheme(option.id))}
                            >
                              <i
                                style="background: linear-gradient(135deg, ${
                                  option.preview[0]
                                } 50%, ${option.preview[2]} 50%)"
                              ></i
                              >${option.label}
                            </button>`,
                        )}
                      </div>
                      <button
                        class="item"
                        data-testid="sign-out"
                        @click=${act(signOut())}
                      >
                        ${icon('logout', 16)} ${t('shell.sign-out')}
                      </button>
                    </div>`
                  : ''
              }
            </div>
          </header>
          <main>${this.pushHint(t)} ${page()}</main>
        </div>`;
    },
})
export class AppShellComponent extends LitElement {
  /** Guests see the sign-in card in place of the page. */
  @property({ type: Boolean })
  protected = false;

  act(action: AppAction): Reader<Deps, void> {
    return ([app]) => app.dispatch(action);
  }

  /**
   * "Get notified on this device" - once, for a browser that can and has not
   * decided yet. It never asks the browser itself: it links to the profile
   * page, where "Allow" is a click (browsers punish a prompt nobody asked for).
   */
  pushHint(t: Translate) {
    const supported =
      typeof Notification !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window;
    if (
      !supported ||
      Notification.permission !== 'default' ||
      localStorage.getItem(PUSH_HINT_KEY) ||
      location.pathname === PATHS.profile
    ) {
      return '';
    }
    return html`<div class="push-hint" data-testid="push-hint">
      ${icon('bell', 16)}
      <span>${t('shell.push-hint')}</span>
      <a
        class="btn small primary"
        href=${PATHS.profile}
        data-testid="push-hint-open"
        @click=${() => localStorage.setItem(PUSH_HINT_KEY, '1')}
        >${t('shell.push-hint.open')}</a
      >
      <button
        class="btn small ghost"
        data-testid="push-hint-dismiss"
        @click=${() => {
          localStorage.setItem(PUSH_HINT_KEY, '1');
          this.requestUpdate();
        }}
      >
        ${t('shell.push-hint.dismiss')}
      </button>
    </div>`;
  }

  /** The bell and its menu: the latest notifications. */
  bell(s: AppState, app: AppStore) {
    const t = translate(s.lang);
    const menu = (name: Menu) => s.menu === name;
    const recent = (s.notifications ?? []).slice(0, 8);
    return html`<div class="dropdown">
      <button
        class="btn icon-only ghost bell"
        aria-label=${t('nav.notifications')}
        data-testid="bell"
        @click=${this.actOf(app)(toggleMenu('bell'))}
      >
        ${icon('bell')}
        ${
          s.unread
            ? html`<span class="count" data-testid="unread"
                >${s.unread > 99 ? '99+' : s.unread}</span
              >`
            : ''
        }
      </button>
      ${
        menu('bell')
          ? html`<div class="panel" data-testid="bell-menu">
              <div class="row">
                <h3>${t('nav.notifications')}</h3>
                <span class="spacer"></span>
                ${
                  s.unread
                    ? html`<button
                        class="btn small ghost"
                        data-testid="mark-all-read"
                        @click=${this.actOf(app)(markAllNotificationsRead())}
                      >
                        ${t('shell.mark-all-read')}
                      </button>`
                    : ''
                }
              </div>
              ${
                !recent.length
                  ? html`<p class="empty">${t('shell.no-notifications')}</p>`
                  : recent.map((n) => {
                      const text = notificationText(s.lang, n);
                      return html`<a
                        class="item notification ${n.read ? '' : 'unread'}"
                        href=${n.link}
                        data-testid="notification"
                        @click=${() => {
                          this.act(markNotificationRead(n.id))([app]);
                          this.act(toggleMenu('bell'))([app]);
                        }}
                      >
                        <span>
                          <strong>${text.title}</strong>
                          <small>${text.body}</small>
                          <small>${formatDate(n.createdAt)}</small>
                        </span>
                      </a>`;
                    })
              }
              <a
                class="item"
                href=${PATHS.notifications}
                data-testid="all-notifications"
                @click=${this.actOf(app)(toggleMenu('bell'))}
                >${t('shell.see-all')}</a
              >
            </div>`
          : ''
      }
    </div>`;
  }

  private actOf(app: AppStore) {
    return (action: AppAction) => () => this.act(action)([app]);
  }

  /** The brand: `APP_LOGO_URL` if the deployment has one, else mark + name. */
  brand() {
    return ENVIRONMENT.APP_LOGO_URL
      ? html`<img
          src=${ENVIRONMENT.APP_LOGO_URL}
          alt=${ENVIRONMENT.APP_NAME}
        />`
      : html`${logo(32)}
          <span data-testid="brand">${ENVIRONMENT.APP_NAME}</span>`;
  }

  languages(s: AppState, app: AppStore) {
    return html`<div class="langs" data-testid="languages">
      ${LANGS.map(
        (lang) =>
          html`<button
            class=${s.lang === lang ? 'current' : ''}
            data-testid="lang-${lang}"
            @click=${() => this.act(setLang(lang))([app])}
          >
            ${lang.toUpperCase()}
          </button>`,
      )}
    </div>`;
  }
}

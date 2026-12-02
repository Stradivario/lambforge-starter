import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement } from '@rxdi/lit-html';
import { formatDate, Lang, notificationText } from '@starter/shared';
import { BehaviorSubject, combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';

import {
  AppStore,
  markAllNotificationsRead,
  markNotificationRead,
  UserContext,
} from '@core/app';
import { translate } from '@core/i18n';
import type { INotification } from '@introspection/index';
import { icon } from '@shared/icons';
import { theme } from '@shared/styles';

import {
  groupByDay,
  INBOX_TABS,
  InboxTab,
  notificationsOfTab,
} from './notifications-view';

type Deps = [AppStore];

interface Model {
  /** null = not loaded yet. Newest first. */
  notifications: INotification[] | null;
  unread: number;
  tab: InboxTab;
  /** `YYYY-MM-DD`, read once when the page opened. */
  today: string;
  lang: Lang;
  context: UserContext | null;
}

/**
 * Route "/notifications": the whole inbox, by day. The notifications live
 * in the app store (the shell's bell shows the latest of the same list), so
 * this page has no store of its own and makes no request: it draws
 * `app.state$`, and a new one arriving over the socket appears by itself.
 *
 * The only state of its own is which tab is shown - local UI state, a
 * `BehaviorSubject` returned from `State`.
 */
@Component<Model, Deps, NotificationsPageComponent>({
  Settings: {
    selector: 'notifications-page',
    styles: [
      theme,
      css`
        .tabs {
          margin-bottom: 16px;
        }
        .tab .count {
          margin-left: 4px;
          font-family: var(--font-mono);
          font-size: 11.5px;
          color: var(--text-muted);
        }
        .day {
          margin: 18px 0 8px;
          font-family: var(--font-mono);
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          color: var(--text-muted);
        }
        .day:first-of-type {
          margin-top: 0;
        }
        .item {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 12px 16px;
          border-bottom: 1px solid var(--border-subtle);
          color: inherit;
          text-decoration: none;
        }
        .item:last-child {
          border-bottom: 0;
        }
        .item:hover {
          background: var(--table-row-hover);
        }
        .dot {
          flex: none;
          width: 8px;
          height: 8px;
          margin-top: 7px;
          border-radius: 50%;
          background: transparent;
        }
        .unread .dot {
          background: var(--primary);
        }
        .text {
          flex: 1;
          min-width: 0;
          overflow-wrap: anywhere;
        }
        .text strong {
          display: block;
          color: var(--text-main);
          font-weight: 500;
        }
        .unread .text strong {
          font-weight: 700;
        }
        .text .muted {
          display: block;
          margin-top: 2px;
        }
        .item .icon {
          margin-top: 3px;
          color: var(--text-muted);
        }
        @media (max-width: 560px) {
          /* the title keeps its line; the action goes under it */
          .page-head h1 {
            flex-basis: 100%;
          }
        }
      `,
    ],
  },
  Providers: DefineDependencies(AppStore)(Container),
  State(this: NotificationsPageComponent, [app]) {
    // which day is "today" is read once, at the edge
    const today = new Date().toISOString().slice(0, 10);
    return app.withContext(
      combineLatest([
        app.select((s) => ({
          notifications: s.notifications,
          unread: s.unread,
        })),
        this.tab$,
      ]).pipe(map(([inbox, tab]) => ({ ...inbox, tab, today }))),
    );
  },
  Render: ([app]) =>
    function (this: NotificationsPageComponent, s: Model) {
      const t = translate(s.lang);
      const all = s.notifications ?? [];
      const shown = notificationsOfTab(all, s.tab);
      const counts: Record<InboxTab, number> = {
        ALL: all.length,
        UNREAD: Math.max(s.unread, all.filter((n) => !n.read).length),
      };

      const row = (n: INotification) => {
        const text = notificationText(s.lang, n);
        return html`<a
          class="item ${n.read ? '' : 'unread'}"
          href=${n.link}
          data-testid="notifications-row"
          @click=${() => this.open(n)([app])}
        >
          <span
            class="dot"
            data-testid=${n.read ? 'notifications-read' : 'notifications-dot'}
            aria-label=${n.read ? '' : t('notifications.new')}
          ></span>
          <span class="text">
            <strong>${text.title}</strong>
            ${text.body ? html`<span>${text.body}</span>` : ''}
          </span>
          ${icon('right', 16)}
        </a>`;
      };

      return html`<app-shell protected>
        <div class="page-head">
          <span class="eyebrow">${s.context?.name ?? ''}</span>
          <h1 data-testid="notifications-title">${t('notifications.title')}</h1>
          ${
            s.unread > 0
              ? html`<button
                  class="btn"
                  data-testid="notifications-mark-all"
                  @click=${() => this.markAll()([app])}
                >
                  ${icon('check', 16)} ${t('notifications.mark-all')}
                </button>`
              : ''
          }
          <p class="lead">
            ${t('notifications.lead')}
            ${
              s.notifications
                ? html`<span
                    class="badge ${s.unread ? 'info' : ''}"
                    data-testid="notifications-unread"
                    >${t('notifications.unread', { count: s.unread })}</span
                  >`
                : ''
            }
          </p>
        </div>
        <div class="tabs" role="tablist">
          ${INBOX_TABS.map(
            (tab) =>
              html`<button
                class="tab ${s.tab === tab ? 'active' : ''}"
                role="tab"
                aria-selected=${s.tab === tab}
                data-testid="notifications-tab-${tab}"
                @click=${() => this.show(tab)}
              >
                ${t(`notifications.tab.${tab}`)}<span class="count"
                  >${s.notifications ? counts[tab] : ''}</span
                >
              </button>`,
          )}
        </div>
        ${
          s.notifications === null
            ? html`<p class="empty" data-testid="notifications-loading">
                ${t('common.loading')}
              </p>`
            : !shown.length
              ? html`<p class="empty" data-testid="notifications-empty">
                  ${
                    all.length
                      ? t('notifications.empty.UNREAD')
                      : t('notifications.empty')
                  }
                </p>`
              : groupByDay(shown).map(
                  ({ day, items }) =>
                    html`<h3 class="day" data-testid="notifications-day">
                        ${
                          day === s.today
                            ? `${t('common.today')} · ${formatDate(day)}`
                            : formatDate(day)
                        }
                      </h3>
                      <section class="card flush">${items.map(row)}</section>`,
                )
        }
      </app-shell>`;
    },
})
export class NotificationsPageComponent extends LitElement {
  /** Local UI state: the tab. The inbox itself is the app store's. */
  tab$ = new BehaviorSubject<InboxTab>('ALL');

  show(tab: InboxTab): void {
    this.tab$.next(tab);
  }

  /** The link navigates by itself; opening an unread one marks it read. */
  open(n: INotification): Reader<Deps, void> {
    return ([app]) => {
      if (!n.read) app.dispatch(markNotificationRead(n.id));
    };
  }

  markAll(): Reader<Deps, void> {
    return ([app]) => app.dispatch(markAllNotificationsRead());
  }
}

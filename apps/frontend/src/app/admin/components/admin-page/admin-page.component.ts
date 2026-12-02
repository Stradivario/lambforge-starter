import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement, TemplateResult } from '@rxdi/lit-html';
import { formatDate, Lang } from '@starter/shared';

import { AppStore, UserContext } from '@core/app';
import { TextKey, Translate, translate } from '@core/i18n';
import type { IAdminActivity, IAdminOverview } from '@introspection/index';
import { FieldChange } from '@shared/components/dynamic-form';
import { icon } from '@shared/icons';
import { theme } from '@shared/styles';

import {
  AdminAction,
  announce,
  enterAdmin,
  openTab,
  redeliver,
  setAnnounceDraft,
  setEventStatus,
  setSearch,
} from '../../store/admin-actions';
import {
  ADMIN_TABS,
  AdminState,
  EVENT_STATUSES,
} from '../../store/admin-state';
import { AdminStore } from '../../store/admin-store';

type Deps = [AdminStore, AppStore];
type Model = AdminState & { lang: Lang; context: UserContext | null };

/** The overview's numbers, each with its label. */
const TILES: [keyof Omit<IAdminOverview, '__typename'>, TextKey][] = [
  ['people', 'admin.tile.people'],
  ['activeLastWeek', 'admin.tile.active'],
  ['todosOpen', 'admin.tile.todos-open'],
  ['todosDone', 'admin.tile.todos-done'],
  ['notificationsLastWeek', 'admin.tile.notifications'],
  ['notificationsPending', 'admin.tile.pending'],
  ['notificationsFailed', 'admin.tile.failed'],
  ['pushDevices', 'admin.tile.devices'],
];
const BAD = ['notificationsFailed'];

const day = (iso: string | null | undefined) =>
  iso ? formatDate(iso.slice(0, 10)) : '-';
const when = (iso: string) =>
  `${formatDate(iso.slice(0, 10))} ${iso.slice(11, 16)}`;

/** An audit code in words (`activity.<CODE>` of the dictionaries). */
const actionText = (t: Translate, action: string) => {
  const key = `activity.${action}`;
  const text = t(key as TextKey);
  return text === key ? action : text;
};

/**
 * Route "/admin" (AdminGuard; the API refuses anyone else anyway): the
 * platform admin's view of every person, notification and change - counts,
 * never what a person wrote. Read-only, except delivering a failed
 * notification again and sending an announcement (a backend-defined form).
 */
@Component<Model, Deps, AdminPageComponent>({
  Settings: {
    selector: 'admin-page',
    styles: [
      theme,
      css`
        .tabs {
          margin-bottom: 16px;
        }
        .bar {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          margin-bottom: 14px;
        }
        .bar .input {
          max-width: 360px;
        }
        .tiles {
          display: grid;
          gap: 12px;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        }
        .tile {
          display: grid;
          gap: 2px;
          padding: 14px 16px;
          color: var(--text-muted);
          font-size: 12.5px;
          font-weight: 600;
        }
        .tile .num {
          font-size: 28px;
          font-weight: 600;
          color: var(--text-main);
        }
        .tile.bad .num {
          color: var(--danger);
        }
        .table td small {
          display: block;
        }
        .detail {
          display: grid;
          gap: 16px;
        }
        .row-link {
          cursor: pointer;
        }
        .row-link:hover td {
          background: var(--surface-sunken);
        }
      `,
    ],
  },
  Providers: DefineDependencies(AdminStore, AppStore)(Container),
  State(this: AdminPageComponent, [store, app]) {
    store.dispatch(enterAdmin());
    return app.withContext(store.select((s) => s));
  },
  Render: ([store]) =>
    function (this: AdminPageComponent, s: Model) {
      const t = translate(s.lang);
      const act = (action: AdminAction) => () => this.act(action)([store]);
      const empty = html`<p class="empty" data-testid="admin-empty">
        ${t('admin.empty')}
      </p>`;
      const loading = html`<p class="empty">${t('common.loading')}</p>`;
      const searchBox = html`<div class="bar">
        <input
          class="input"
          type="search"
          data-testid="admin-search"
          placeholder=${t('admin.search')}
          .value=${s.search}
          @input=${(e: Event) =>
            this.act(setSearch((e.target as HTMLInputElement).value))([store])}
        />
      </div>`;
      const activityTable = (rows: IAdminActivity[]) =>
        rows.length
          ? html`<table class="table" data-testid="admin-activity">
              <thead>
                <tr>
                  <th>${t('admin.col.when')}</th>
                  <th>${t('admin.col.who')}</th>
                  <th>${t('admin.col.what')}</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(
                  (a) =>
                    html`<tr data-testid="admin-activity-row">
                      <td class="num small">${when(a.at)}</td>
                      <td>${a.actor}</td>
                      <td>
                        ${actionText(t, a.action)}
                        <small class="muted"
                          >${[a.subject, a.detail].filter(Boolean).join(' · ')}</small
                        >
                      </td>
                    </tr>`,
                )}
              </tbody>
            </table>`
          : empty;

      const overview = (): TemplateResult =>
        s.overview
          ? html`<div class="tiles" data-testid="admin-tiles">
              ${TILES.map(
                ([key, text]) =>
                  html`<div
                    class="card tile ${BAD.includes(key) && s.overview![key] ? 'bad' : ''}"
                    data-testid="admin-tile-${key}"
                  >
                    <span class="num">${s.overview![key]}</span>
                    ${t(text)}
                  </div>`,
              )}
            </div>`
          : loading;

      const users = (): TemplateResult =>
        html`${searchBox}
        ${
          s.users === null
            ? loading
            : s.users.length
              ? html`<section class="card flush">
                  <table class="table" data-testid="admin-users">
                    <thead>
                      <tr>
                        <th>${t('admin.col.person')}</th>
                        <th>${t('admin.col.todos')}</th>
                        <th>${t('admin.col.devices')}</th>
                        <th>${t('admin.col.first')}</th>
                        <th>${t('admin.col.last')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${s.users.map(
                        (u) =>
                          html`<tr data-testid="admin-user">
                            <td>
                              <b>${u.name || u.email || u.userId}</b
                              ><small class="muted">${u.email ?? ''}</small>
                            </td>
                            <td class="num">${u.todos}</td>
                            <td class="num">${u.pushDevices}</td>
                            <td class="num small">${day(u.firstSeenAt)}</td>
                            <td class="num small">${day(u.lastSeenAt)}</td>
                          </tr>`,
                      )}
                    </tbody>
                  </table>
                </section>`
              : empty
        }`;

      const notifications = (): TemplateResult =>
        html`<div class="bar">
            <select
              class="input"
              data-testid="admin-event-status"
              @change=${(e: Event) =>
                this.act(
                  setEventStatus(
                    (e.target as HTMLSelectElement)
                      .value as AdminState['eventStatus'],
                  ),
                )([store])}
            >
              ${EVENT_STATUSES.map(
                (st) =>
                  html`<option value=${st} ?selected=${s.eventStatus === st}>
                    ${st || t('admin.status.all')}
                  </option>`,
              )}
            </select>
          </div>
          ${
            s.events === null
              ? loading
              : s.events.length
                ? html`<section class="card flush">
                    <table class="table" data-testid="admin-events">
                      <thead>
                        <tr>
                          <th>${t('admin.col.when')}</th>
                          <th>${t('admin.col.type')}</th>
                          <th>${t('admin.col.status')}</th>
                          <th>${t('admin.col.delivered')}</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        ${s.events.map(
                          (e) =>
                            html`<tr
                              data-testid="admin-event"
                              data-status=${e.status}
                            >
                              <td class="num small">${when(e.createdAt)}</td>
                              <td>
                                ${e.type}<small class="muted"
                                  >× ${e.recipients}</small
                                >
                              </td>
                              <td>
                                <span
                                  class="badge ${e.status === 'DONE' ? 'ok' : e.status === 'FAILED' ? 'danger' : 'warn'}"
                                  >${e.status}</span
                                >
                                ${e.error ? html`<small class="muted">${e.error}</small>` : ''}
                              </td>
                              <td class="num">
                                ${e.inbox} / ${e.email} / ${e.push}
                              </td>
                              <td>
                                ${
                                  e.status === 'FAILED' ||
                                  e.status === 'PENDING'
                                    ? html`<button
                                        class="btn small"
                                        data-testid="admin-redeliver"
                                        ?disabled=${s.loading}
                                        @click=${act(redeliver(e.id))}
                                      >
                                        ${t('admin.redeliver')}
                                      </button>`
                                    : ''
                                }
                              </td>
                            </tr>`,
                        )}
                      </tbody>
                    </table>
                  </section>`
                : empty
          }`;

      // The form is the API's (form "announcement"): <dynamic-form> renders
      // it, its `users` options come from the people this page lists.
      const announcement = (): TemplateResult =>
        s.form
          ? html`<section class="card" data-testid="admin-announce">
              <p class="lead">${t('admin.announce.lead')}</p>
              <dynamic-form
                prefix="announce"
                .form=${s.form}
                .values=${s.draft}
                .errors=${s.problems}
                .options=${{
                  users: (s.users ?? []).map((u) => ({
                    value: u.userId,
                    label: u.name || u.email || u.userId,
                  })),
                }}
                ?disabled=${s.loading}
                @field-change=${(e: FieldChange) =>
                  this.act(
                    setAnnounceDraft({ [e.detail.name]: e.detail.value }),
                  )([store])}
                @form-submit=${act(announce())}
              >
                <div slot="actions" class="toolbar">
                  <button
                    class="btn primary"
                    type="button"
                    ?disabled=${s.loading}
                    data-testid="admin-announce-send"
                    @click=${act(announce())}
                  >
                    ${icon('send', 16)} ${t('admin.announce.send')}
                  </button>
                  ${
                    s.sent === null
                      ? ''
                      : html`<span
                          class="badge ok"
                          data-testid="admin-announce-sent"
                          >${t('admin.announce.sent', { count: s.sent })}</span
                        >`
                  }
                </div>
              </dynamic-form>
            </section>`
          : loading;

      const body = {
        overview,
        users,
        notifications,
        activity: () =>
          s.activity === null
            ? loading
            : html`<section class="card flush">
                ${activityTable(s.activity)}
              </section>`,
        announce: announcement,
      }[s.tab];

      return html`<app-shell protected>
        <div class="page-head">
          <span class="eyebrow">${s.context?.email ?? ''}</span>
          <h1 data-testid="admin-title">${t('admin.title')}</h1>
          <p class="lead">${t('admin.lead')}</p>
        </div>
        <div class="tabs" role="tablist">
          ${ADMIN_TABS.map(
            (tab) =>
              html`<button
                class="tab ${s.tab === tab ? 'active' : ''}"
                role="tab"
                aria-selected=${s.tab === tab}
                data-testid="admin-tab-${tab}"
                @click=${act(openTab(tab))}
              >
                ${t(`admin.tab.${tab}` as TextKey)}
              </button>`,
          )}
        </div>
        ${
          s.error
            ? html`<p class="error" role="alert" data-testid="admin-error">
                ${s.error}
              </p>`
            : ''
        }
        ${body()}
      </app-shell>`;
    },
})
export class AdminPageComponent extends LitElement {
  act(action: AdminAction): Reader<[AdminStore], void> {
    return ([store]) => store.dispatch(action);
  }
}

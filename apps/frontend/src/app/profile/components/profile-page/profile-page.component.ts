import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement } from '@rxdi/lit-html';
import { formatDate, Lang } from '@starter/shared';

import { AppStore, UserContext } from '@core/app';
import { TextKey, translate } from '@core/i18n';
import { isInstalled, isIos } from '@core/pwa';
import type { INotificationPreference } from '@introspection/index';
import { icon } from '@shared/icons';
import { theme } from '@shared/styles';

import {
  disablePush,
  enablePush,
  enterProfile,
  installApp,
  ProfileAction,
  removeDevice,
  sendTest,
  toggle,
} from '../../store/profile-actions';
import { Channel, flipped, ProfileState } from '../../store/profile-state';
import { ProfileStore } from '../../store/profile-store';

type Deps = [ProfileStore, AppStore];
type Model = ProfileState & { lang: Lang; context: UserContext | null };

/** An audit code in words (`activity.<CODE>` of the dictionaries). */
const actionText = (t: (k: TextKey) => string, action: string) => {
  const key = `activity.${action}` as TextKey;
  const text = t(key);
  return text === key ? action : text;
};

/**
 * Route "/profile": the person's own notifications - this device's push,
 * e-mail / push per category, the devices, installing the app, and the
 * person's own audit trail.
 */
@Component<Model, Deps, ProfilePageComponent>({
  Settings: {
    selector: 'profile-page',
    styles: [
      theme,
      css`
        .sections {
          display: grid;
          gap: 16px;
        }
        .card {
          display: grid;
          gap: 12px;
        }
        .card h2,
        .card p {
          margin: 0;
        }
        .trail {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          gap: 6px;
        }
        .trail li {
          display: flex;
          gap: 10px;
          align-items: baseline;
        }
        .device {
          display: flex;
          align-items: flex-start;
          gap: 14px;
        }
        .device .state {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          border-radius: 12px;
          background: var(--surface-sunken);
          color: var(--text-muted);
          flex: none;
        }
        .device .state.on {
          background: var(--success-soft, var(--surface-sunken));
          color: var(--success, var(--primary));
        }
        .device .text {
          display: grid;
          gap: 4px;
          flex: 1;
        }
        .matrix td.switch,
        .matrix th.switch {
          width: 90px;
          text-align: center;
        }
        .devices li {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 0;
          border-bottom: 1px solid var(--border-subtle);
        }
        .devices li:last-child {
          border-bottom: 0;
        }
        .devices ul {
          list-style: none;
          margin: 0;
          padding: 0;
        }
        .devices .what {
          flex: 1;
          display: grid;
        }
      `,
    ],
  },
  Providers: DefineDependencies(ProfileStore, AppStore)(Container),
  State(this: ProfilePageComponent, [store, app]) {
    store.dispatch(enterProfile());
    return app.withContext(store.select((s) => s));
  },
  Render: ([store]) =>
    function (this: ProfilePageComponent, s: Model) {
      const t = translate(s.lang);
      const act = (action: ProfileAction) => () => this.act(action)([store]);
      const busy = (what: ProfileState['busy']) => s.busy === what;
      const flip = (p: INotificationPreference, channel: Channel) =>
        act(
          toggle({
            category: p.category,
            channel,
            preferences: flipped(
              s.settings?.preferences ?? [],
              p.category,
              channel,
            ),
          }),
        );

      const device = html`<section class="card" data-testid="profile-device">
        <h2>${t('profile.device')}</h2>
        <div class="device">
          <span class="state ${s.device === 'on' ? 'on' : ''}"
            >${icon('bell', 20)}</span
          >
          <div class="text">
            <p data-testid="profile-device-state" data-state=${s.device}>
              ${t(`profile.device.${s.device}` as TextKey)}
            </p>
            <div class="toolbar">
              ${
                s.device === 'off'
                  ? html`<button
                      class="btn primary"
                      data-testid="profile-push-enable"
                      ?disabled=${busy('enable')}
                      @click=${act(enablePush())}
                    >
                      ${icon('bell', 16)} ${t('profile.device.enable')}
                    </button>`
                  : ''
              }
              ${
                s.device === 'on'
                  ? html`<button
                      class="btn"
                      data-testid="profile-push-disable"
                      ?disabled=${busy('disable')}
                      @click=${act(disablePush())}
                    >
                      ${t('profile.device.disable')}
                    </button>`
                  : ''
              }
              <button
                class="btn ghost"
                data-testid="profile-push-test"
                ?disabled=${busy('test')}
                @click=${act(sendTest())}
              >
                ${icon('send', 16)} ${t('profile.device.test')}
              </button>
            </div>
          </div>
        </div>
        ${
          s.notice === 'enabled' ||
          s.notice === 'disabled' ||
          s.notice === 'test-sent'
            ? html`<p class="notice" data-testid="profile-notice">
                ${t(`profile.device.${s.notice}` as TextKey)}
              </p>`
            : ''
        }
      </section>`;

      const installCard = isInstalled()
        ? html`<section class="card" data-testid="profile-install">
            <h2>${t('profile.install')}</h2>
            <p class="muted">${t('profile.install.done')}</p>
          </section>`
        : s.canInstall || isIos() || s.notice === 'installed'
          ? html`<section class="card" data-testid="profile-install">
              <h2>${t('profile.install')}</h2>
              <p class="muted">
                ${isIos() ? t('profile.install.ios') : t('profile.install.lead')}
              </p>
              ${
                s.notice === 'installed'
                  ? html`<p class="notice">
                      ${t('profile.install.installed')}
                    </p>`
                  : s.canInstall
                    ? html`<div class="toolbar">
                        <button
                          class="btn primary"
                          data-testid="profile-install-button"
                          ?disabled=${busy('install')}
                          @click=${act(installApp())}
                        >
                          ${icon('plus', 16)} ${t('profile.install.button')}
                        </button>
                      </div>`
                    : ''
              }
            </section>`
          : '';

      const matrix = html`<section
        class="card flush"
        data-testid="profile-channels"
      >
        <div style="padding:18px 22px 4px">
          <h2>${t('profile.channels')}</h2>
          <p class="muted small">${t('profile.channels.lead')}</p>
        </div>
        ${
          s.settings
            ? html`<table class="table matrix">
                <thead>
                  <tr>
                    <th>${t('profile.channels.category')}</th>
                    <th class="switch">${t('profile.channels.email')}</th>
                    <th class="switch">${t('profile.channels.push')}</th>
                  </tr>
                </thead>
                <tbody>
                  ${s.settings.preferences
                    .filter((p) => p.category !== 'SYSTEM')
                    .map(
                      (p) =>
                        html`<tr
                          data-testid="profile-category"
                          data-category=${p.category}
                        >
                          <td>
                            ${t(`profile.category.${p.category}` as TextKey)}
                          </td>
                          <td class="switch">
                            <label class="switch">
                              <input
                                type="checkbox"
                                data-testid="profile-email-${p.category}"
                                aria-label=${t('profile.channels.email')}
                                .checked=${p.email}
                                @change=${flip(p, 'email')}
                              />
                            </label>
                          </td>
                          <td class="switch">
                            <label class="switch">
                              <input
                                type="checkbox"
                                data-testid="profile-push-${p.category}"
                                aria-label=${t('profile.channels.push')}
                                .checked=${p.push}
                                @change=${flip(p, 'push')}
                              />
                            </label>
                          </td>
                        </tr>`,
                    )}
                </tbody>
              </table>`
            : html`<p class="empty">${t('common.loading')}</p>`
        }
        ${
          s.notice === 'saved'
            ? html`<p
                class="notice"
                style="margin:0 22px 16px"
                data-testid="profile-saved"
              >
                ${t('profile.channels.saved')}
              </p>`
            : ''
        }
      </section>`;

      const devices = html`<section
        class="card devices"
        data-testid="profile-devices"
      >
        <h2>${t('profile.devices')}</h2>
        ${
          s.settings?.devices.length
            ? html`<ul>
                ${s.settings.devices.map(
                  (d) =>
                    html`<li data-testid="profile-device-row">
                      ${icon('bell', 16)}
                      <span class="what">
                        <b>${d.label}</b>
                        <small class="muted"
                          >${t('profile.devices.since', {
                            date: formatDate(d.createdAt.slice(0, 10)),
                          })}${
                            d.lastSentAt
                              ? html` ·
                                ${t('profile.devices.last', {
                                  date: formatDate(d.lastSentAt.slice(0, 10)),
                                })}`
                              : ''
                          }</small
                        >
                      </span>
                      <button
                        class="btn small ghost"
                        data-testid="profile-device-remove"
                        ?disabled=${busy('remove')}
                        @click=${act(removeDevice(d.id))}
                      >
                        ${t('profile.devices.remove')}
                      </button>
                    </li>`,
                )}
              </ul>`
            : html`<p class="muted" data-testid="profile-devices-none">
                ${t('profile.devices.none')}
              </p>`
        }
      </section>`;

      // the person's own audit trail (account `activity`)
      const activity = html`<section
        class="card"
        data-testid="profile-activity"
      >
        <h2>${t('profile.activity')}</h2>
        <p class="muted">${t('profile.activity.lead')}</p>
        ${
          s.activity?.length
            ? html`<ul class="trail">
                ${s.activity.map(
                  (a) =>
                    html`<li data-testid="profile-activity-row">
                      <span class="num small muted"
                        >${formatDate(a.at.slice(0, 10))}</span
                      >
                      <span>${actionText(t, a.action)}</span>
                      <b>${a.subject ?? ''}</b>
                    </li>`,
                )}
              </ul>`
            : html`<p class="muted">${t('profile.activity.none')}</p>`
        }
      </section>`;

      return html`<app-shell protected>
        <div class="page-head">
          <span class="eyebrow">${s.context?.name ?? ''}</span>
          <h1 data-testid="profile-title">${t('profile.title')}</h1>
          <p class="lead">${t('profile.lead')}</p>
        </div>
        ${
          s.error
            ? html`<p class="error" role="alert" data-testid="profile-error">
                ${s.error}
              </p>`
            : ''
        }
        <div class="sections">
          ${device} ${installCard} ${matrix} ${devices} ${activity}
        </div>
      </app-shell>`;
    },
})
export class ProfilePageComponent extends LitElement {
  act(action: ProfileAction): Reader<[ProfileStore], void> {
    return ([store]) => store.dispatch(action);
  }
}

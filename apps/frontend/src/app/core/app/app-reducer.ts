import { produce } from 'immer';
import { on, reducer } from 'ts-action';

import {
  checkVerification,
  failed,
  markAllNotificationsRead,
  markNotificationRead,
  meLoaded,
  notificationReceived,
  notificationsLoaded,
  sendVerificationEmail,
  setLang,
  setTheme,
  toggleMenu,
  verificationEmailSent,
} from './app-actions';
import { AppState, initialAppState } from './app-state';

/**
 * Pure: state + action -> state. The initial state (language, theme) is
 * read from storage by the store and passed in.
 */
export const appReducer = (initial: AppState = initialAppState('en', '')) =>
  reducer<AppState>(
    initial,

    on(meLoaded, (s, { payload }) =>
      produce(s, (d) => {
        d.me = payload;
        if (s.verification === 'checking') {
          d.verification = payload.viewer.emailVerified ? '' : 'unverified';
        }
        d.error = '';
      }),
    ),

    on(setLang, (s, { payload }) =>
      s.lang === payload
        ? s
        : produce(s, (d) => {
            d.lang = payload;
          }),
    ),
    on(setTheme, (s, { payload }) =>
      s.theme === payload
        ? s
        : produce(s, (d) => {
            d.theme = payload;
          }),
    ),
    on(toggleMenu, (s, { payload }) =>
      produce(s, (d) => {
        d.menu = s.menu === payload ? '' : payload;
      }),
    ),

    on(failed, (s, { payload }) =>
      produce(s, (d) => {
        d.error = payload;
        if (s.verification === 'sending' || s.verification === 'checking') {
          d.verification = '';
        }
      }),
    ),
    on(sendVerificationEmail, (s) =>
      produce(s, (d) => {
        d.verification = 'sending';
        d.error = '';
      }),
    ),
    on(verificationEmailSent, (s) =>
      produce(s, (d) => {
        d.verification = 'sent';
      }),
    ),
    on(checkVerification, (s) =>
      produce(s, (d) => {
        d.verification = 'checking';
        d.error = '';
      }),
    ),

    on(notificationsLoaded, (s, { payload }) =>
      produce(s, (d) => {
        d.notifications = payload.items;
        d.unread = payload.unread;
      }),
    ),
    // idempotent: a reconnect may deliver the same event twice
    on(notificationReceived, (s, { payload }) =>
      (s.notifications ?? []).some((n) => n.id === payload.id)
        ? s
        : produce(s, (d) => {
            d.notifications = [payload, ...(s.notifications ?? [])];
            if (!payload.read) d.unread = s.unread + 1;
          }),
    ),
    on(markNotificationRead, (s, { payload }) => {
      const target = (s.notifications ?? []).find((n) => n.id === payload);
      if (!target || target.read) return s;
      return produce(s, (d) => {
        d.notifications = (s.notifications ?? []).map((n) =>
          n.id === payload ? { ...n, read: true } : n,
        );
        d.unread = Math.max(0, s.unread - 1);
      });
    }),
    on(markAllNotificationsRead, (s) =>
      s.unread === 0
        ? s
        : produce(s, (d) => {
            d.notifications = (s.notifications ?? []).map((n) => ({
              ...n,
              read: true,
            }));
            d.unread = 0;
          }),
    ),
  );

import type { Lang } from '@starter/shared';
import { action, payload } from 'ts-action';

import type {
  IMe,
  INotification,
  INotificationPage,
} from '@introspection/index';

import type { Menu } from './app-state';

// --- session ---
/** The shell rendered for the first time: find out who is here. */
export const appStarted = action('[app] started');
export const meLoaded = action('[app] me loaded', payload<IMe>());
export const signOut = action('[app] sign out');

// --- preferences ---
export const setLang = action('[app] set lang', payload<Lang>());
export const setTheme = action('[app] set theme', payload<string>());
export const toggleMenu = action('[app] toggle menu', payload<Menu>());

// --- e-mail verification ---
export const failed = action('[app] failed', payload<string>());
/** Send Firebase's verification e-mail; the payload is where its link returns. */
export const sendVerificationEmail = action(
  '[app] send verification e-mail',
  payload<string>(),
);
export const verificationEmailSent = action('[app] verification e-mail sent');
/** "I have clicked the link": refresh the account and ask the API again. */
export const checkVerification = action('[app] check verification');

// --- inbox ---
export const notificationsLoaded = action(
  '[app] notifications loaded',
  payload<INotificationPage>(),
);
/** An event of the `notificationReceived` subscription. */
export const notificationReceived = action(
  '[app] notification received',
  payload<INotification>(),
);
export const markNotificationRead = action(
  '[app] mark read',
  payload<string>(),
);
export const markAllNotificationsRead = action('[app] mark all read');

/** Every action of the app store (its public `dispatch` takes these). */
export type AppAction = ReturnType<
  | typeof appStarted
  | typeof meLoaded
  | typeof signOut
  | typeof setLang
  | typeof setTheme
  | typeof toggleMenu
  | typeof failed
  | typeof sendVerificationEmail
  | typeof verificationEmailSent
  | typeof checkVerification
  | typeof notificationsLoaded
  | typeof notificationReceived
  | typeof markNotificationRead
  | typeof markAllNotificationsRead
>;

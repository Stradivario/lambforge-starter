import type { FormErrors, FormValues } from '@starter/shared';
import { action, payload } from 'ts-action';

import type {
  IAdminActivity,
  IAdminNotificationEvent,
  IAdminOverview,
  IAdminUser,
  IFormDefinition,
} from '@introspection/index';

import type { AdminState, AdminTab } from './admin-state';

export const enterAdmin = action('[admin] enter');
export const openTab = action('[admin] tab', payload<AdminTab>());
export const setSearch = action('[admin] search', payload<string>());
export const setEventStatus = action(
  '[admin] event status',
  payload<AdminState['eventStatus']>(),
);
export const redeliver = action('[admin] redeliver', payload<string>());

export const overviewLoaded = action(
  '[admin] overview',
  payload<IAdminOverview>(),
);
export const usersLoaded = action('[admin] users', payload<IAdminUser[]>());
export const eventsLoaded = action(
  '[admin] events',
  payload<IAdminNotificationEvent[]>(),
);
export const eventRedelivered = action(
  '[admin] redelivered',
  payload<IAdminNotificationEvent>(),
);
export const activityLoaded = action(
  '[admin] activity',
  payload<IAdminActivity[]>(),
);
export const failed = action('[admin] failed', payload<string>());

// --- announcements (the backend-defined "announcement" form) ---
/** The form and the people it may go to (its `users` options). */
export const announceLoaded = action(
  '[admin] announce loaded',
  payload<{ form: IFormDefinition | null; users: IAdminUser[] }>(),
);
export const setAnnounceDraft = action(
  '[admin] announce draft',
  payload<Partial<FormValues>>(),
);
export const announce = action('[admin] announce');
export const announceProblems = action(
  '[admin] announce problems',
  payload<FormErrors>(),
);
export const announced = action('[admin] announced', payload<number>());

export type AdminAction = ReturnType<
  | typeof enterAdmin
  | typeof openTab
  | typeof setSearch
  | typeof setEventStatus
  | typeof redeliver
  | typeof overviewLoaded
  | typeof usersLoaded
  | typeof eventsLoaded
  | typeof eventRedelivered
  | typeof activityLoaded
  | typeof failed
  | typeof announceLoaded
  | typeof setAnnounceDraft
  | typeof announce
  | typeof announceProblems
  | typeof announced
>;

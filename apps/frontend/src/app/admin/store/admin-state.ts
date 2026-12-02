import type { FormErrors, FormValues } from '@starter/shared';

import type {
  IAdminActivity,
  IAdminNotificationEvent,
  IAdminOverview,
  IAdminUser,
  IFormDefinition,
} from '@introspection/index';

export const ADMIN_TABS = [
  'overview',
  'users',
  'notifications',
  'activity',
  'announce',
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];

export const EVENT_STATUSES = [
  '',
  'PENDING',
  'SENDING',
  'DONE',
  'FAILED',
] as const;

/**
 * The platform admin panel - one store (`AdminStore`). Every list is loaded
 * when its tab opens (null = not loaded yet); a search reloads its list.
 */
export interface AdminState {
  tab: AdminTab;
  search: string;
  overview: IAdminOverview | null;
  users: IAdminUser[] | null;
  events: IAdminNotificationEvent[] | null;
  eventStatus: (typeof EVENT_STATUSES)[number];
  activity: IAdminActivity[] | null;
  /** The "announcement" form (backend-defined) and its values. */
  form: IFormDefinition | null;
  draft: FormValues;
  problems: FormErrors;
  /** How many the last announcement went to (null = none sent yet). */
  sent: number | null;
  loading: boolean;
  error: string;
}

export const initialAdminState: AdminState = {
  tab: 'overview',
  search: '',
  overview: null,
  users: null,
  events: null,
  eventStatus: '',
  activity: null,
  form: null,
  draft: {},
  problems: {},
  sent: null,
  loading: false,
  error: '',
};

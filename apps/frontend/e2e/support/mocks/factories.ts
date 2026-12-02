import { FORMS, formView } from '@starter/shared';

import type {
  IActivity,
  IAdminNotificationEvent,
  IAdminOverview,
  IAdminUser,
  IFormDefinition,
  IMe,
  INotification,
  INotificationSettings,
  ITodo,
} from '../../../src/app/@introspection';

/**
 * Complete objects of the API, as it would send them: every field a
 * document selects (null included) and the `__typename`s. A spec says only
 * what matters to it - `todo({ title: 'Ship', priority: 'HIGH' })`.
 * Typed by the GENERATED types: a schema change shows up here first.
 */
let sequence = 0;
const nextId = (prefix: string) => `${prefix}-${++sequence}`;

/** Who is signed in. `me('ADMIN')` is a platform admin. */
export const me = (role: 'USER' | 'ADMIN' = 'USER'): IMe => ({
  __typename: 'Me',
  viewer: {
    __typename: 'Viewer',
    id: 'ada',
    role,
    email: 'ada@example.com',
    emailVerified: true,
    name: 'Ada Lovelace',
    picture: null,
  },
  firstSeenAt: '2026-11-01T09:00:00.000Z',
});

export const GUEST: IMe = {
  __typename: 'Me',
  viewer: {
    __typename: 'Viewer',
    id: 'guest',
    role: 'GUEST',
    email: null,
    emailVerified: false,
    name: null,
    picture: null,
  },
  firstSeenAt: null,
};

export const todo = (o: Partial<ITodo> = {}): ITodo => ({
  __typename: 'Todo',
  id: nextId('t'),
  title: 'Renew the domain',
  notes: null,
  priority: 'NORMAL',
  dueDate: null,
  remind: true,
  done: false,
  doneAt: null,
  overdue: false,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
  ...o,
});

export const activity = (o: Partial<IActivity> = {}): IActivity => ({
  __typename: 'Activity',
  id: nextId('a'),
  at: '2026-12-01T09:00:00.000Z',
  actor: 'Ada Lovelace',
  action: 'TODO_CREATED',
  subject: 'Renew the domain',
  detail: null,
  ...o,
});

export const notification = (
  o: Partial<INotification> = {},
): INotification => ({
  __typename: 'Notification',
  id: nextId('n'),
  type: 'TODOS_DUE',
  actor: null,
  subject: 'Renew the domain',
  detail: null,
  amount: null,
  dueDate: '2026-12-02',
  count: 1,
  link: '/',
  read: false,
  createdAt: '2026-12-01T09:00:00.000Z',
  ...o,
});

/** The person's notification settings: every category on, no device. */
export const notificationSettings = (
  over: Partial<INotificationSettings> = {},
): INotificationSettings => ({
  __typename: 'NotificationSettings',
  pushPublicKey: '',
  preferences: (['TODOS', 'ANNOUNCEMENTS', 'SYSTEM'] as const).map(
    (category) => ({
      __typename: 'NotificationPreference',
      category,
      email: true,
      push: true,
    }),
  ),
  devices: [],
  ...over,
});

export const adminOverview = (
  o: Partial<IAdminOverview> = {},
): IAdminOverview => ({
  __typename: 'AdminOverview',
  people: 3,
  activeLastWeek: 2,
  todosOpen: 7,
  todosDone: 4,
  notificationsLastWeek: 12,
  notificationsPending: 0,
  notificationsFailed: 1,
  pushDevices: 2,
  ...o,
});

export const adminUser = (o: Partial<IAdminUser> = {}): IAdminUser => ({
  __typename: 'AdminUser',
  userId: nextId('u'),
  email: 'bob@example.com',
  name: 'Bob',
  firstSeenAt: '2026-11-20T09:00:00.000Z',
  lastSeenAt: '2026-12-01T08:00:00.000Z',
  todos: 2,
  pushDevices: 1,
  ...o,
});

export const adminEvent = (
  o: Partial<IAdminNotificationEvent> = {},
): IAdminNotificationEvent => ({
  __typename: 'AdminNotificationEvent',
  id: nextId('e'),
  type: 'TODOS_DUE',
  recipients: 1,
  status: 'DONE',
  attempts: 1,
  createdAt: '2026-12-01T07:00:00.000Z',
  deliveredAt: '2026-12-01T07:00:01.000Z',
  inbox: 1,
  email: 1,
  push: 0,
  error: null,
  ...o,
});

/** A form as the API serves it (`form(name)`): the shared definition, in English. */
export const formDefinition = (name: string): IFormDefinition => {
  const view = formView(FORMS[name], 'en');
  return {
    __typename: 'FormDefinition',
    name: view.name,
    fields: view.fields.map((f) => ({
      __typename: 'FormField',
      name: f.name,
      type: f.type.toUpperCase(),
      label: f.label,
      placeholder: f.placeholder,
      hint: f.hint,
      required: f.required,
      min: f.min ?? null,
      max: f.max ?? null,
      maxLength: f.maxLength ?? null,
      pattern: f.pattern ?? null,
      options: f.options.map((o) => ({ __typename: 'FormOption', ...o })),
      optionsFrom: f.optionsFrom?.toUpperCase() ?? null,
      visibleWhen: f.visibleWhen
        ? { __typename: 'FormCondition', ...f.visibleWhen }
        : null,
      value: f.value,
      half: f.half,
    })),
  } as unknown as IFormDefinition;
};

import type {
  IActivity,
  IAdminNotificationEvent,
  IAdminOverview,
  IAdminUser,
  IMe,
  INotification,
  INotificationSettings,
  ITodo,
} from '../../../src/app/@introspection';
import { adminOverview, me, notificationSettings } from './factories';

/** What the mocked API "has" during one test. */
export interface MockState {
  /** Who is signed in (default: Ada, a USER). `GUEST` = nobody, `me('ADMIN')`. */
  me: IMe;
  todos: ITodo[];
  /** The person's own audit trail (`activity`). */
  activity: IActivity[];
  notifications: INotification[];
  /** The person's notification settings (`notificationSettings`). */
  notificationSettings: INotificationSettings;
  // --- the admin panel ---
  adminOverview: IAdminOverview;
  adminUsers: IAdminUser[];
  adminEvents: IAdminNotificationEvent[];

  /** Every MUTATION the page sent, in order. */
  calls: { operationName: string; variables: Record<string, unknown> }[];
  /** Every operation name the page sent (queries too). */
  operations: string[];
  /** The `x-lang` header of every request. */
  langs: string[];
  /** Operation name or root field -> the error message the API answers with. */
  fail: Record<string, string>;
  /** Subscriptions the page has open, by operation name. */
  subscriptions: string[];
  /** The payload of every socket `connection_init` (token, language). */
  socketInits: Record<string, unknown>[];
  /** `operations.length` at each `connection_init` (what came after a connect). */
  socketInitAt: number[];
  /** Refuse the next N socket connections (an expired token, a restart). */
  refuseSockets: number;
  /**
   * Push an event to every open subscription of `operationName` - what the
   * server does when something happens elsewhere. `data` is the payload's
   * `data` (`{ notificationReceived: {...} }`, with `__typename`s).
   */
  push(operationName: string, data: object): void;
  /**
   * What the API's `LiveChanges.tell` does: a `changed` event on the socket
   * (kind, action, ids). A mutation resolver calls it for what it changed,
   * as the real service does - the page reads the thing again by itself.
   */
  changed(
    kind: string,
    action: 'CREATED' | 'UPDATED' | 'DELETED',
    ids: string[],
  ): void;
}

export const makeMockState = (o: Partial<MockState> = {}): MockState => ({
  me: me(),
  todos: [],
  activity: [],
  notifications: [],
  notificationSettings: notificationSettings(),
  adminOverview: adminOverview(),
  adminUsers: [],
  adminEvents: [],
  calls: [],
  operations: [],
  langs: [],
  fail: {},
  subscriptions: [],
  socketInits: [],
  socketInitAt: [],
  refuseSockets: 0,
  // replaced by installGraphQLMock
  push: () => {
    throw new Error('installGraphQLMock(page, state) first');
  },
  changed(kind, action, ids) {
    // after the mutation's answer, like the real publish
    setTimeout(() =>
      this.push('Changed', {
        changed: { __typename: 'Change', kind, action, ids },
      }),
    );
  },
  ...o,
});

/** The mutations of one operation, e.g. `callsOf(state, 'CreateTodo')`. */
export const callsOf = (state: MockState, operationName: string) =>
  state.calls.filter((c) => c.operationName === operationName);

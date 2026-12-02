import type { Resolver } from '../graphql-mock';
import { formDefinition } from './factories';

/** The `account` domain (+ admin and forms), mocked: one resolver per root field. */
export const accountResolvers: Record<string, Resolver> = {
  me: (_args, state) => state.me,
  viewer: (_args, state) => state.me.viewer,
  form: ({ name }) => formDefinition(String(name)),
  activity: (_args, state) => state.activity,
  // --- the admin panel ---
  adminOverview: (_args, state) => state.adminOverview,
  adminUsers: ({ search }, state) =>
    state.adminUsers.filter(
      (u) =>
        !search ||
        `${u.name} ${u.email}`
          .toLowerCase()
          .includes(String(search).toLowerCase()),
    ),
  adminNotificationEvents: ({ status }, state) =>
    state.adminEvents.filter((e) => !status || e.status === status),
  adminActivity: (_args, state) =>
    state.activity.map((a) => ({
      ...a,
      __typename: 'AdminActivity',
      userId: 'ada',
    })),
  adminRedeliverNotification: ({ id }, state) => {
    const event = state.adminEvents.find((e) => e.id === id)!;
    Object.assign(event, { status: 'DONE', error: null, attempts: 1 });
    return event;
  },
  adminAnnounce: ({ input }, state) =>
    (input as { audience: string }).audience === 'ONE'
      ? 1
      : state.adminUsers.length,
};

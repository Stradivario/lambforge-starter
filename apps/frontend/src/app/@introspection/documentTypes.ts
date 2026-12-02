/* eslint-disable prettier/prettier */

function strEnum<T extends string>(o: Array<T>): { [K in T]: K } {
  return o.reduce((res, key) => {
    res[key] = key;
    return res;
  }, Object.create(null));
}
export const DocumentTypes = strEnum(['activity.query.graphql',
'form.query.graphql',
'me.query.graphql',
'admin-announce.mutation.graphql',
'admin-redeliver-notification.mutation.graphql',
'admin-activity.query.graphql',
'admin-notification-events.query.graphql',
'admin-overview.query.graphql',
'admin-users.query.graphql',
'notification-settings.fragment.graphql',
'notification.fragment.graphql',
'delete-push-subscription.mutation.graphql',
'mark-all-notifications-read.mutation.graphql',
'mark-notification-read.mutation.graphql',
'save-notification-preferences.mutation.graphql',
'save-push-subscription.mutation.graphql',
'send-test-notification.mutation.graphql',
'notification-settings.query.graphql',
'notifications.query.graphql',
'notification-received.subscription.graphql',
'todo.fragment.graphql',
'create-todo.mutation.graphql',
'delete-todo.mutation.graphql',
'set-todo-done.mutation.graphql',
'update-todo.mutation.graphql',
'todos.query.graphql',
'todo-changed.subscription.graphql']);
export type DocumentTypes = keyof typeof DocumentTypes;
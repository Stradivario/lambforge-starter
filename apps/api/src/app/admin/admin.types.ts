import {
  GraphQLInputObjectType,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

const text = (description: string) => ({ type: GraphQLString, description });
const required = (description: string) => ({
  type: new GraphQLNonNull(GraphQLString),
  description,
});
const count = (description: string) => ({
  type: new GraphQLNonNull(GraphQLInt),
  description,
});

/** The platform at a glance (platform admins only). */
export const AdminOverviewType = new GraphQLObjectType({
  name: 'AdminOverview',
  fields: {
    people: count('Accounts that signed in'),
    activeLastWeek: count('Accounts seen in the last 7 days'),
    todosOpen: count('Todos not done'),
    todosDone: count('Todos done'),
    notificationsLastWeek: count('Notification events of the last 7 days'),
    notificationsPending: count('Events waiting in the outbox'),
    notificationsFailed: count('Events that failed to deliver'),
    pushDevices: count('Devices that get push'),
  },
});

export const AdminUserType = new GraphQLObjectType({
  name: 'AdminUser',
  description:
    'An account, as the app recorded it at sign-in (accounts live in Firebase)',
  fields: {
    userId: required('Account id'),
    email: text('E-mail'),
    name: text('Name'),
    firstSeenAt: required('First sign-in here'),
    lastSeenAt: required('Last seen'),
    todos: count('Their todos'),
    pushDevices: count('Devices that get push'),
  },
});

export const AdminActivityType = new GraphQLObjectType({
  name: 'AdminActivity',
  fields: {
    id: required('Entry id'),
    userId: required('Whose data'),
    at: required('When'),
    actor: required('Who'),
    action: required('What (ACTIVITY_ACTIONS)'),
    subject: text('The thing'),
    detail: text('The specifics'),
  },
});

export const AdminNotificationEventType = new GraphQLObjectType({
  name: 'AdminNotificationEvent',
  fields: {
    id: required('Event id'),
    type: required('Notification type'),
    recipients: count('People it is for'),
    status: required('PENDING / SENDING / DONE / FAILED'),
    attempts: count('Delivery attempts'),
    createdAt: required('Created'),
    deliveredAt: text('Delivered'),
    inbox: count('Bell rows written'),
    email: count('E-mails sent'),
    push: count('Pushes sent'),
    error: text('Why it failed'),
  },
});

export const AnnouncementInputType = new GraphQLInputObjectType({
  name: 'AnnouncementInput',
  description: 'Checked with the `announcement` form',
  fields: {
    audience: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'ALL or ONE',
    },
    userId: { type: GraphQLString, description: 'With ONE: the account' },
    title: { type: new GraphQLNonNull(GraphQLString) },
    body: { type: new GraphQLNonNull(GraphQLString) },
  },
});

export const listOf = (type: GraphQLObjectType) =>
  new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type)));

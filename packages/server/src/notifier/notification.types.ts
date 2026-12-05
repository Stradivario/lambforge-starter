import {
  GraphQLBoolean,
  GraphQLFloat,
  GraphQLInt,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';

const text = (description: string) => ({ type: GraphQLString, description });
const required = (description: string) => ({
  type: new GraphQLNonNull(GraphQLString),
  description,
});

/**
 * One notification - served by the inbox (apps/notifications) AND by the
 * live stream (apps/subscriptions): one definition for both apps.
 */
export const NotificationType = new GraphQLObjectType({
  name: 'Notification',
  description:
    'Something that happened and concerns the signed-in user. It carries the facts, not a sentence: the reader renders it in their language',
  fields: {
    id: required('Notification id'),
    type: required(
      'One of NOTIFICATION_TYPES (@starter/shared): TODOS_DUE, ANNOUNCEMENT, TEST',
    ),
    actor: text('Display name of who did it'),
    subject: text('What it is about: a todo title, an announcement title'),
    detail: text('Free text a person wrote (an announcement)'),
    amount: { type: GraphQLFloat, description: 'An amount to pay, in EUR' },
    dueDate: text('A deadline, YYYY-MM-DD'),
    count: {
      type: GraphQLInt,
      description: 'How many things it sums up (a digest)',
    },
    link: required('The page of the app it opens, e.g. /requests'),
    read: {
      type: new GraphQLNonNull(GraphQLBoolean),
      description: 'The user has seen it',
    },
    createdAt: required('When it happened, ISO 8601 (UTC)'),
  },
});

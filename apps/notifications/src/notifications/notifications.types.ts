import {
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
} from '@gapi/core';
import { NotificationType } from '@starter/server';

export const NotificationPageType = new GraphQLObjectType({
  name: 'NotificationPage',
  description: "The signed-in user's inbox",
  fields: {
    items: {
      type: new GraphQLNonNull(
        new GraphQLList(new GraphQLNonNull(NotificationType)),
      ),
      description: 'Newest first',
    },
    unread: {
      type: new GraphQLNonNull(GraphQLInt),
      description: 'How many are unread in total',
    },
  },
});

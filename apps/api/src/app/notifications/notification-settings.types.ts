import {
  GraphQLBoolean,
  GraphQLEnumType,
  GraphQLInputObjectType,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from '@gapi/core';
import { NOTIFICATION_CATEGORIES } from '@starter/shared';

const required = (description: string) => ({
  type: new GraphQLNonNull(GraphQLString),
  description,
});
const flag = (description: string) => ({
  type: new GraphQLNonNull(GraphQLBoolean),
  description,
});

export const NotificationCategoryType = new GraphQLEnumType({
  name: 'NotificationCategory',
  description:
    'What a notification is about - the unit a person switches e-mail / push on or off for',
  values: Object.fromEntries(
    NOTIFICATION_CATEGORIES.map((c) => [c, { value: c }]),
  ),
});

export const NotificationPreferenceType = new GraphQLObjectType({
  name: 'NotificationPreference',
  description:
    "One category's channels for the signed-in person. The bell always keeps everything.",
  fields: {
    category: { type: new GraphQLNonNull(NotificationCategoryType) },
    email: flag('E-mail for things to act on in this category'),
    push: flag('Push to every device the person allowed'),
  },
});

export const NotificationPreferenceInputType = new GraphQLInputObjectType({
  name: 'NotificationPreferenceInput',
  fields: {
    category: { type: new GraphQLNonNull(NotificationCategoryType) },
    email: flag('E-mail on / off'),
    push: flag('Push on / off'),
  },
});

export const PushDeviceType = new GraphQLObjectType({
  name: 'PushDevice',
  description:
    'A browser / installed app of the signed-in person that allowed notifications',
  fields: {
    id: required('Device id'),
    label: required('"Chrome on Android"'),
    createdAt: required('When it was allowed'),
    lastSentAt: {
      type: GraphQLString,
      description: 'The last push sent to it',
    },
    lastError: {
      type: GraphQLString,
      description: 'Why the last push failed, if it did',
    },
  },
});

export const NotificationSettingsType = new GraphQLObjectType({
  name: 'NotificationSettings',
  description: "The signed-in person's notification settings",
  fields: {
    pushPublicKey: required(
      'The VAPID public key a browser subscribes with; empty = push is not configured on this deployment',
    ),
    preferences: {
      type: new GraphQLNonNull(
        new GraphQLList(new GraphQLNonNull(NotificationPreferenceType)),
      ),
      description: 'Every category, with its channels',
    },
    devices: {
      type: new GraphQLNonNull(
        new GraphQLList(new GraphQLNonNull(PushDeviceType)),
      ),
      description: 'The devices push goes to',
    },
  },
});

export const PushSubscriptionInputType = new GraphQLInputObjectType({
  name: 'PushSubscriptionInput',
  description: "A browser's PushSubscription (its JSON: endpoint + keys)",
  fields: {
    endpoint: required('PushSubscription.endpoint'),
    p256dh: required('keys.p256dh'),
    auth: required('keys.auth'),
  },
});

import {
  Controller,
  GraphQLBoolean,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLString,
  Mutation,
  Query,
  Type,
} from '@gapi/core';
import type { GraphqlContext } from '@starter/server';
import { NotificationDispatcher, NotificationType } from '@starter/server';

import { NotificationSettingsService } from './notification-settings.service';
import {
  NotificationPreferenceInputType,
  NotificationSettingsType,
  PushDeviceType,
  PushSubscriptionInputType,
} from './notification-settings.types';
import { NotificationsService } from './notifications.service';
import { NotificationPageType } from './notifications.types';

/** The `notifications` subgraph: the signed-in user's inbox. */
@Controller()
export class NotificationsController {
  constructor(
    private notificationsService: NotificationsService,
    private settings: NotificationSettingsService,
    dispatcher: NotificationDispatcher,
  ) {
    // Lambda `notifications` listens on the central subject and delivers
    // what is left in the outbox (a no-op in every other mode). Here, not in
    // the module: controllers are built after the database is connected.
    dispatcher.start();
  }

  @Type(new GraphQLNonNull(NotificationPageType))
  @Query(
    {
      limit: {
        type: GraphQLInt,
        description: 'How many, newest first (default 50, max 200)',
      },
      unreadOnly: { type: GraphQLBoolean, description: 'Only the unread ones' },
    },
    {
      description: "The signed-in user's notifications, with the unread count",
    },
  )
  notifications(
    _root: unknown,
    args: { limit?: number; unreadOnly?: boolean },
    { user }: GraphqlContext,
  ) {
    return this.notificationsService.list(user, args.limit, args.unreadOnly);
  }

  @Type(new GraphQLNonNull(NotificationType))
  @Mutation(
    {
      id: {
        type: new GraphQLNonNull(GraphQLString),
        description: 'Notification id',
      },
    },
    { description: 'Mark one notification as read' },
  )
  markNotificationRead(
    _root: unknown,
    args: { id: string },
    { user }: GraphqlContext,
  ) {
    return this.notificationsService.markRead(user, args.id);
  }

  @Type(new GraphQLNonNull(GraphQLInt))
  @Mutation(
    {},
    {
      description:
        "Mark all of the signed-in user's notifications as read; answers how many were unread",
    },
  )
  markAllNotificationsRead(
    _root: unknown,
    _args: unknown,
    { user }: GraphqlContext,
  ) {
    return this.notificationsService.markAllRead(user);
  }

  // --- the person's own settings: categories x channels, devices ---

  @Type(new GraphQLNonNull(NotificationSettingsType))
  @Query(
    {},
    {
      description:
        "The signed-in person's notification settings: e-mail / push per category, the devices push goes to, and the key to subscribe a new one",
    },
  )
  notificationSettings(
    _root: unknown,
    _args: unknown,
    { user }: GraphqlContext,
  ) {
    return this.settings.get(user);
  }

  @Type(new GraphQLNonNull(NotificationSettingsType))
  @Mutation(
    {
      preferences: {
        type: new GraphQLNonNull(
          new GraphQLList(new GraphQLNonNull(NotificationPreferenceInputType)),
        ),
        description:
          'Categories to set; a category left out keeps its default (on)',
      },
    },
    {
      description: 'Switch e-mail / push per category for the signed-in person',
    },
  )
  saveNotificationPreferences(
    _root: unknown,
    args: { preferences: never[] },
    { user }: GraphqlContext,
  ) {
    return this.settings.savePreferences(user, args.preferences);
  }

  @Type(new GraphQLNonNull(PushDeviceType))
  @Mutation(
    {
      subscription: { type: new GraphQLNonNull(PushSubscriptionInputType) },
      userAgent: {
        type: GraphQLString,
        description: "The browser's user agent (names the device)",
      },
    },
    {
      description:
        'This browser allows push notifications for the signed-in person',
    },
  )
  savePushSubscription(
    _root: unknown,
    args: { subscription: never; userAgent?: string | null },
    { user }: GraphqlContext,
  ) {
    return this.settings.saveDevice(user, args.subscription, args.userAgent);
  }

  @Type(new GraphQLNonNull(GraphQLBoolean))
  @Mutation(
    {
      id: {
        type: GraphQLString,
        description: 'A device id from notificationSettings',
      },
      endpoint: {
        type: GraphQLString,
        description: "Or this browser's subscription endpoint",
      },
    },
    { description: "Stop push to one of the signed-in person's devices" },
  )
  deletePushSubscription(
    _root: unknown,
    args: { id?: string | null; endpoint?: string | null },
    { user }: GraphqlContext,
  ) {
    return this.settings.removeDevice(user, args);
  }

  @Type(new GraphQLNonNull(GraphQLBoolean))
  @Mutation(
    {},
    {
      description:
        'Send a test notification to oneself through the whole pipeline: the bell and every allowed device',
    },
  )
  sendTestNotification(
    _root: unknown,
    _args: unknown,
    { user }: GraphqlContext,
  ) {
    return this.settings.sendTest(user);
  }
}

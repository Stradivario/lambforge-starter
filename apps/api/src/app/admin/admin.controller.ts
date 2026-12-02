import {
  Controller,
  GraphQLInt,
  GraphQLNonNull,
  GraphQLString,
  Mutation,
  Query,
  Type,
} from '@gapi/core';
import type { IAnnouncementInput } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';

import { AdminService } from './admin.service';
import {
  AdminActivityType,
  AdminNotificationEventType,
  AdminOverviewType,
  AdminUserType,
  AnnouncementInputType,
  listOf,
} from './admin.types';

const search = {
  search: { type: GraphQLString, description: 'Part of a name, e-mail or id' },
};

/**
 * The platform admin panel's API: every resolver is ADMIN-only (the
 * permission map) and the service checks the role again.
 */
@Controller()
export class AdminController {
  constructor(private admin: AdminService) {}

  @Type(new GraphQLNonNull(AdminOverviewType))
  @Query({}, { description: 'Platform admins: the platform at a glance' })
  adminOverview(_r: unknown, _a: unknown, { user }: GraphqlContext) {
    return this.admin.overview(user);
  }

  @Type(listOf(AdminUserType))
  @Query(search, {
    description:
      'Platform admins: every account that signed in, last seen first',
  })
  adminUsers(_r: unknown, a: { search?: string }, { user }: GraphqlContext) {
    return this.admin.users(user, a.search);
  }

  @Type(listOf(AdminNotificationEventType))
  @Query(
    {
      status: {
        type: GraphQLString,
        description: 'PENDING / SENDING / DONE / FAILED',
      },
    },
    { description: 'Platform admins: the notification outbox, newest 200' },
  )
  adminNotificationEvents(
    _r: unknown,
    a: { status?: string },
    { user }: GraphqlContext,
  ) {
    return this.admin.notificationEvents(user, a.status);
  }

  @Type(listOf(AdminActivityType))
  @Query(
    {
      limit: {
        type: GraphQLInt,
        description: 'How many, newest first (default 100, max 500)',
      },
    },
    { description: 'Platform admins: the audit trail of everyone' },
  )
  adminActivity(_r: unknown, a: { limit?: number }, { user }: GraphqlContext) {
    return this.admin.activity(user, a.limit);
  }

  @Type(new GraphQLNonNull(AdminNotificationEventType))
  @Mutation(
    {
      id: { type: new GraphQLNonNull(GraphQLString), description: 'Event id' },
    },
    {
      description:
        'Platform admins: deliver a failed or stuck notification again',
    },
  )
  adminRedeliverNotification(
    _r: unknown,
    a: { id: string },
    { user }: GraphqlContext,
  ) {
    return this.admin.redeliver(user, a.id);
  }

  @Type(new GraphQLNonNull(GraphQLInt))
  @Mutation(
    { input: { type: new GraphQLNonNull(AnnouncementInputType) } },
    {
      description:
        'Platform admins: a message to everyone or one account (the `announcement` form). Answers how many it went to',
    },
  )
  adminAnnounce(
    _r: unknown,
    a: { input: IAnnouncementInput },
    { user }: GraphqlContext,
  ) {
    return this.admin.announce(user, a.input);
  }
}

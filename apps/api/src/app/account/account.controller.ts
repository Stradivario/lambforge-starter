import {
  Controller,
  GraphQLInt,
  GraphQLNonNull,
  Query,
  Type,
} from '@gapi/core';
import { map } from 'rxjs/operators';

import type { GraphqlContext } from '@app/app.context';

import { AccountService } from './account.service';
import { ActivityType, listOf, MeType, ViewerType } from './account.types';

@Controller()
export class AccountController {
  constructor(private account: AccountService) {}

  @Type(new GraphQLNonNull(MeType))
  @Query(
    {},
    {
      description:
        'The caller: role GUEST until a valid token is sent. Signing in records the account (first / last seen)',
    },
  )
  me(_root: unknown, _args: unknown, context: GraphqlContext) {
    return this.account.me(context?.user);
  }

  @Type(new GraphQLNonNull(ViewerType))
  @Query(
    {},
    { description: 'Who the caller is (a quick check: GUEST/USER/ADMIN)' },
  )
  viewer(_root: unknown, _args: unknown, context: GraphqlContext) {
    return this.account.me(context?.user).pipe(map((me) => me.viewer));
  }

  @Type(listOf(ActivityType))
  @Query(
    { limit: { type: GraphQLInt, description: 'At most (default 50)' } },
    { description: "The caller's own audit trail, newest first" },
  )
  activity(
    _root: unknown,
    { limit }: { limit?: number | null },
    { user }: GraphqlContext,
  ) {
    return this.account.activity(user, limit);
  }
}

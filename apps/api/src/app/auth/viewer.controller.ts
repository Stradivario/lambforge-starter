import {
  Controller,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
  Query,
  Type,
} from '@gapi/core';

import type { GraphqlContext } from '@app/app.context';

export const ViewerType = new GraphQLObjectType({
  name: 'Viewer',
  description: 'Who the current request is, as the API sees them',
  fields: {
    id: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'Account id (Firebase uid), or "guest"',
    },
    role: {
      type: new GraphQLNonNull(GraphQLString),
      description: 'GUEST (not signed in), USER or ADMIN',
    },
    email: { type: GraphQLString, description: 'Account email' },
    name: { type: GraphQLString, description: 'Display name' },
    picture: { type: GraphQLString, description: 'Avatar URL' },
  },
});

@Controller()
export class ViewerController {
  @Type(new GraphQLNonNull(ViewerType))
  @Query(
    {},
    { description: 'The caller: role GUEST until a valid token is sent' },
  )
  viewer(_root: unknown, _args: unknown, context: GraphqlContext) {
    const u = context?.user;
    return {
      id: u?.id ?? 'guest',
      role: u?.type ?? 'GUEST',
      email: u?.email ?? null,
      name: u?.name ?? null,
      picture: u?.picture ?? null,
    };
  }
}

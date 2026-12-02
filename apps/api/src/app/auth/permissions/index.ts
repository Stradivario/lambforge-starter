import { AccessControl, Union } from '@gapi/ac';
import type { IMutation, IQuery, ISubscription } from '@starter/shared';

import type { GraphqlContext } from '@app/app.context';

import { ADMIN } from './admin';
import { GUEST } from './guest';
import { SYSTEM } from './system';
import { USER } from './user';

/**
 * Role-based access: one permission map per role (GUEST < USER < ADMIN, each
 * spreading the one below; SYSTEM is the scheduler, apart), checked for every resolver in the RESOLVER_HOOK
 * (auth.providers.ts). A resolver missing from a role's map is DENIED - add
 * every new GraphQL field here.
 *
 * The keys are typed by the generated `IQuery & IMutation & ISubscription`: a new field shows
 * up here only after `npm run introspect` + `npm run build:shared`.
 */
export enum GraphqlActions {
  query,
  mutation,
  subscription,
  event,
}

export enum Roles {
  GUEST,
  USER,
  ADMIN,
  SYSTEM,
}

export type Resolvers = IQuery & IMutation & ISubscription;

export type RolePermissions = Union<
  { R: unknown },
  Resolvers,
  typeof GraphqlActions,
  GraphqlContext
>['R'];

export const Permissions: Union<
  typeof Roles,
  Resolvers,
  typeof GraphqlActions,
  GraphqlContext
> = {
  GUEST,
  USER,
  ADMIN,
  SYSTEM,
};

export const ac = new AccessControl<
  typeof Roles,
  Resolvers,
  typeof GraphqlActions,
  GraphqlContext
>(Permissions);

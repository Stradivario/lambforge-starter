import { InjectionToken } from '@gapi/core';

/** Roles, lowest to highest - see `auth/permissions`. */
export type UserRole = 'GUEST' | 'USER' | 'ADMIN';

export interface IUserType {
  /** Firebase uid, or 'guest'. */
  id: string;
  type: UserRole;
  email?: string;
  name?: string;
  picture?: string;
}

/**
 * The context of every resolver. HTTP: built per request by
 * ON_REQUEST_HANDLER. WebSocket: built once per socket by
 * `SubscriptionAuth.onSubConnection` (auth/subscription-auth.ts).
 */
export interface GraphqlContext {
  user: IUserType;
}

/**
 * What the subscription server asks "who is this socket?"
 * (`LambforgeConfig.pubsub.authentication`). A token here, in the config
 * layer, so config.ts does not import the auth module that provides it.
 */
export interface SubscriptionAuthentication {
  onSubConnection(
    connectionParams: Record<string, unknown>,
  ): Promise<GraphqlContext>;
}

export const SUBSCRIPTION_AUTH = new InjectionToken<SubscriptionAuthentication>(
  'subscription-auth',
);

import { InjectionToken } from '@gapi/core';
import type { Lang } from '@starter/shared';

/**
 * Roles of an ACCOUNT, lowest to highest - see `auth/permissions`. Whose
 * data a USER may touch is decided by the service (every query carries the
 * owner: `userId: user.id`). Roles INSIDE a group of people (owner, member)
 * are a tenancy layer - skill `multi-tenancy`.
 * SYSTEM is not a person: the scheduler lambda, proven by a service key.
 */
export type UserRole = 'GUEST' | 'USER' | 'ADMIN' | 'SYSTEM';

export interface IUserType {
  /** Firebase uid, 'guest' or 'system'. */
  id: string;
  type: UserRole;
  email?: string;
  emailVerified?: boolean;
  name?: string;
  picture?: string;
  /** The language the caller reads (`x-lang` header): refusals use it. */
  lang: Lang;
  /**
   * `mcp` when the call comes from an AI assistant (the MCP runtime stamps
   * `x-lambforge-via`). The assistant acts as the person - except where a
   * service says "people only" (`via === 'mcp'` is refused there).
   */
  via?: string;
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

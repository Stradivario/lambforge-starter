import {
  Boom,
  GenericGapiResolversType,
  ON_REQUEST_HANDLER,
  RESOLVER_HOOK,
} from '@gapi/core';
import type { Request } from '@hapi/hapi';
import { message } from '@starter/shared';
import { firstValueFrom } from 'rxjs';

import { ENVIRONMENT } from '@app/app.constants';
import type { GraphqlContext } from '@app/app.context';

import { buildContext, Headers } from './auth-context';
import { ac } from './permissions';
import { subscriptionAuthProvider } from './subscription-auth';

/**
 * The whole authorization layer, registered once in app.module.ts:
 *
 *  ON_REQUEST_HANDLER  every HTTP request: who is calling -> `context.user`
 *  SUBSCRIPTION_AUTH   every new WebSocket: who is it -> `context.user`
 *  RESOLVER_HOOK       every resolver (for a subscription: every event it
 *                      delivers): may this role call this field?
 *                      (default DENY - see auth/permissions)
 *
 * There are no guards or interceptors: a resolver missing from the
 * permission maps is refused for everyone.
 */
export const authProviders = [
  subscriptionAuthProvider,
  {
    provide: RESOLVER_HOOK,
    useFactory: () => (resolver: GenericGapiResolversType) => {
      const resolve = resolver.resolve.bind(resolver.target);
      const field = resolver.method_name as never;
      const action = resolver.method_type as never;
      resolver.resolve = async function (root, args, context, info, ...rest) {
        const user = (context as GraphqlContext)?.user;
        // The public subscriptions lambda answers nothing but subscriptions
        // (and the runtime's `status` health check).
        if (
          ENVIRONMENT.SUBSCRIPTIONS_ONLY &&
          resolver.method_type !== 'subscription' &&
          resolver.method_name !== 'status'
        ) {
          throw Boom.forbidden(
            message(user?.lang ?? 'en', 'error.subscriptions-only'),
          );
        }
        const role = user?.type ?? 'GUEST';
        const allowed = await ac.validate(role, action, field)(args, context);
        if (!allowed) {
          throw role === 'GUEST'
            ? Boom.unauthorized(message(user?.lang ?? 'en', 'error.sign-in'))
            : Boom.forbidden(message(user?.lang ?? 'en', 'error.not-allowed'));
        }
        return resolve(root, args, context, info, ...rest);
      };
      return resolver;
    },
  },
  {
    provide: ON_REQUEST_HANDLER,
    useFactory:
      () =>
      (next: (context: GraphqlContext) => GraphqlContext, request: Request) =>
        // The framework hook is typed to return a Promise: convert at the
        // very end (RxJS first - AGENTS.md).
        firstValueFrom(buildContext(request.headers as Headers)).then(
          (context) => next(context),
        ),
  },
];

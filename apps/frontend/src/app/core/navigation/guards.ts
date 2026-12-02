import { Inject, Injectable } from '@rxdi/core';
import {
  CanActivateCommands,
  CanActivateContext,
  CanActivateResolver,
} from '@rxdi/router';
import { filter, first, map } from 'rxjs/operators';

import { appStarted, AppStore, userContext } from '@core/app';

import { PATHS } from './pages';

/**
 * Pages of PLATFORM admins (the API's ADMIN role: a verified e-mail in
 * PLATFORM_ADMIN_EMAIL). The guard waits until the app knows who is here:
 * a guest passes (the page's `<app-shell protected>` shows the sign-in card
 * on the address they asked for); a signed-in non-admin goes home.
 *
 * The API refuses a non-admin anyway - this is the navigation of it. A
 * guard per role of a multi-tenant app looks the same (skill
 * `multi-tenancy`).
 */
@Injectable()
export class AdminGuard implements CanActivateResolver {
  @Inject(AppStore)
  private app!: AppStore;

  canActivate(_context: CanActivateContext, commands: CanActivateCommands) {
    // A guard runs before any page (and its shell) exists: it is what
    // starts the session on a deep link.
    this.app.dispatch(appStarted());
    return this.app.state$.pipe(
      // null = Firebase / the API still answering
      filter((state) => state.me !== null),
      first(),
      map((state) => {
        const user = userContext(state);
        return !user || user.isAdmin ? true : commands.redirect(PATHS.todos);
      }),
    ) as never;
  }
}

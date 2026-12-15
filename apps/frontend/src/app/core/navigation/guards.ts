import { Inject, Injectable } from '@rxdi/core';
import {
  CanActivateCommands,
  CanActivateContext,
  CanActivateResolver,
  Outlet,
} from '@rxdi/router';
import { NEVER, Observable, of } from 'rxjs';
import { filter, first, switchMap } from 'rxjs/operators';

import { appStarted, AppStore, UserContext, userContext } from '@core/app';

import { isCurrent, PATHS, signInPath } from './pages';

/**
 * The guards: a page that needs a person says so HERE, on its route
 * (app.module.ts) - never in its effects. A guard runs before the page (and
 * its store effects on `enterX`) exist, so the page starts only once the
 * app knows who is here: the token is ready, every request of the page goes
 * out as that person. On a direct visit or a reload, too.
 *
 *   SignedInGuard   every signed-in person; a guest goes to
 *                   `/sign-in?next=<the address>` and comes back after
 *   AdminGuard      platform admins; a guest the same, another role home
 *
 * A guard per role of a multi-tenant app looks like AdminGuard (skill
 * `multi-tenancy`). The API refuses anyone else anyway - this is the
 * navigation of it.
 */
abstract class PersonGuard implements CanActivateResolver {
  @Inject(AppStore)
  protected app!: AppStore;

  /** May this signed-in person open the page? */
  protected abstract allows(user: UserContext): boolean;

  canActivate(context: CanActivateContext, commands: CanActivateCommands) {
    // A route with lazy `children` matches as a PREFIX: `/` is asked about
    // every address (`/sign-in` too). Guard only the route's own pages.
    const path = String(context.route.path);
    if (!isCurrent(path, context.pathname)) return true;
    // A guard runs before any page (and its shell) exists: it is what
    // starts the session on a deep link.
    this.app.dispatch(appStarted());
    return this.app.state$.pipe(
      // null = Firebase / the API still answering
      filter((state) => state.me !== null),
      first(),
      switchMap((state): Observable<unknown> => {
        const user = userContext(state);
        if (user) {
          return of(this.allows(user) ? true : commands.redirect(PATHS.todos));
        }
        // a guest: the sign-in page, with the address to come back to (a
        // redirect would lose the query string - `go` keeps it; the static
        // one, as the outlet may not exist yet on a first load); this
        // navigation is dropped for the new one
        Outlet.go(signInPath(this.address(context)));
        return NEVER;
      }),
    ) as never;
  }

  /** The address that was asked for (with its query on a direct visit). */
  private address(context: CanActivateContext): string {
    const path = context.pathname;
    return path === location.pathname ? path + location.search : path;
  }
}

/** Pages of every signed-in person (todos, inbox, profile...). */
@Injectable()
export class SignedInGuard extends PersonGuard {
  protected allows(): boolean {
    return true;
  }
}

/**
 * Pages of PLATFORM admins (the API's ADMIN role: a verified e-mail in
 * PLATFORM_ADMIN_EMAIL); a signed-in non-admin goes home.
 */
@Injectable()
export class AdminGuard extends PersonGuard {
  protected allows(user: UserContext): boolean {
    return user.isAdmin;
  }
}

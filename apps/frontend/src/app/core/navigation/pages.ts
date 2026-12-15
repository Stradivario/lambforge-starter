import type { TextKey } from '@core/i18n';

/**
 * Who a page is for: every signed-in person, or platform admins. A
 * multi-tenant app adds its roles here (skill `multi-tenancy`: `'owner'`,
 * `'member'` and a guard per role).
 */
export type PageAccess = 'all' | 'admin';

export interface Page {
  /** The route path - the SAME string `app.module.ts` registers. */
  path: string;
  /** Its name in the navigation (a dictionary key). */
  key: TextKey;
  /** An icon of `@shared/icons`. */
  icon: string;
  access: PageAccess;
  /** Shown in the sidebar (a page reached another way says false). */
  nav: boolean;
}

/**
 * THE list of pages: one entry per route of the app. The route table
 * (`app.module.ts`), the sidebar (`app-shell`) and the route guards all read
 * it, so a page's path and who may open it are written once.
 *
 * A new page: an entry here (in the order of the sidebar), its route in
 * `app.module.ts` built with `PATHS`, and its folder in `eslint.config.mjs`
 * (skill `frontend-screen`).
 */
export const PATHS = {
  todos: '/',
  notifications: '/notifications',
  profile: '/profile',
  admin: '/admin',
  welcome: '/welcome',
  signIn: '/sign-in',
} as const;

export const PAGES: Page[] = [
  {
    path: PATHS.todos,
    key: 'nav.todos',
    icon: 'todos',
    access: 'all',
    nav: true,
  },
  {
    path: PATHS.notifications,
    key: 'nav.notifications',
    icon: 'bell',
    access: 'all',
    nav: true,
  },
  {
    path: PATHS.profile,
    key: 'nav.profile',
    icon: 'settings',
    access: 'all',
    nav: true,
  },
  {
    path: PATHS.admin,
    key: 'nav.admin',
    icon: 'admin',
    access: 'admin',
    nav: true,
  },
];

/**
 * The sign-in page for a guest who asked for `next` (a path of this app):
 * after sign-in it goes there. Only an in-app path is kept - never another
 * site (`//evil.example`) and never the sign-in page itself.
 */
export const signInPath = (next: string): string =>
  isInApp(next) && next !== PATHS.welcome
    ? `${PATHS.signIn}?next=${encodeURIComponent(next)}`
    : PATHS.signIn;

/** Where to go after sign-in: `?next=` if it is an in-app path, else home. */
export const afterSignIn = (next: string | null): string =>
  next && isInApp(next) ? next : PATHS.todos;

const isInApp = (path: string): boolean =>
  path.startsWith('/') &&
  !path.startsWith('//') &&
  !path.startsWith('/\\') &&
  path.split('?')[0] !== PATHS.signIn;

/** May this person open a page with that access? */
export const mayOpen = (access: PageAccess, isAdmin: boolean): boolean =>
  access === 'all' || (access === 'admin' && isAdmin);

/** Is `path` the page at `pathname`, or one below it (`/admin/users`)? */
export const isCurrent = (path: string, pathname: string): boolean =>
  path === '/'
    ? pathname === '/'
    : pathname === path || pathname.startsWith(`${path}/`);

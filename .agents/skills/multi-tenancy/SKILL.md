---
name: multi-tenancy
description: A RECIPE (the starter has no tenancy) for data shared by a group - workspaces, members with roles, invitations to a verified e-mail - as a `tenancy` layer between audit and notifier with an AccessService every service method calls first (a foreign record answers "not found"), workspace-scoped stores and audit entries, notifications to members by role, an active workspace + switcher + role guards in the frontend, and the e2e cases. USE BEFORE adding workspaces / teams / organisations, members, roles inside a group, invitations, or when one person's data must be seen by others.
---

# Multi-tenancy (recipe)

The starter is owner-scoped: every record has `userId`, every `where`
carries `userId: user.id`. When people share data, add a **tenant**. Names
below are a suggestion (`workspace`, roles `OWNER` / `ADMIN` / `MEMBER`).

## 1. The layer (`packages/server/src/tenancy/`)

A layer, not an app: every app needs it, so it lives in `@starter/server`
(apps never import each other). A folder with an `index.ts`, its export in
`packages/server/src/index.ts`, and the row
`{ name: 'tenancy', paths: ['tenancy'] }` in `layers` of
`packages/server/eslint.config.mjs`, between `audit` and `notifier`
(no aliases: the apps import it from `@starter/server`); its module in the
`AppModule` of every app that uses it (and of `apps/api`); collections
`workspaces`, `members` in `COLLECTIONS` + `INDEXES`
(`members: [{ workspaceId: 1, userId: 1 }, { email: 1 }]`).

```ts
// tenancy.records.ts
export type Role = 'OWNER' | 'ADMIN' | 'MEMBER';
export interface WorkspaceRecord { id: string; name: string; createdAt: string }
export interface MemberRecord {
  id: string; workspaceId: string;
  userId: string | null;            // null while INVITED
  email: string; name: string | null;
  role: Role; status: 'INVITED' | 'ACTIVE'; createdAt: string;
}
export type Level = 'member' | 'admin' | 'owner';
const RANK: Record<Role, number> = { MEMBER: 0, ADMIN: 1, OWNER: 2 };
export const reaches = (role: Role, level: Level) =>
  RANK[role] >= { member: 0, admin: 1, owner: 2 }[level];
```

## 2. AccessService - the first call of every service method

```ts
export interface Access { workspaceId: string; role: Role; member: MemberRecord }

@Injectable()
export class AccessService {
  constructor(@Inject(Stores) private stores: Stores) {}

  /** The caller's membership, or a refusal. `hidden`: answer "not found". */
  in(user: IUserType, workspaceId: string, level: Level = 'member',
     hidden: MessageKey = 'thing.workspace'): Observable<Access> {
    return this.stores.collection<MemberRecord>('members')
      .findOne({ workspaceId, userId: user.id, status: 'ACTIVE' })
      .pipe(map((member) => {
        if (!member) throw notFound(user.lang, hidden);      // never "it exists elsewhere"
        if (!reaches(member.role, level))
          throw refusal(user.lang, 'error.workspace.role', undefined, 'forbidden');
        return { workspaceId, role: member.role, member };
      }));
  }

  /** A record named by id: load it, then check ITS workspace. */
  record<T extends { id: string; workspaceId: string }>(
    user: IUserType, name: CollectionName, id: string, level: Level, thing: MessageKey,
  ): Observable<{ access: Access; record: T }> {
    return this.stores.collection<T>(name).findOne({ id } as Where<T>).pipe(
      switchMap((record) => record
        ? this.in(user, record.workspaceId, level, thing).pipe(map((access) => ({ access, record })))
        : throwError(() => notFound(user.lang, thing))),
    );
  }
}
```

A service then reads:

```ts
update(user: IUserType, id: string, input: IProjectUpdateInput) {
  return this.access.record<ProjectRecord>(user, 'projects', id, 'admin', 'thing.project').pipe(
    switchMap(({ access, record }) =>
      this.projects.update({ id, workspaceId: access.workspaceId }, { ...input, updatedAt: now() })),
    this.audit.after(user, (p) => ({ action: 'PROJECT_UPDATED', subject: p?.title, workspaceId: p?.workspaceId })),
  );
}
```

- Records carry `workspaceId` (instead of / beside `userId`); EVERY `where`
  carries it. The workspace id may arrive as an argument - the membership
  and the role never do: they come from `members` by `context.user.id`.
- Permission maps stay "a signed-in person may call it" (`user.ts`): the
  record must be loaded to know its workspace, so a map can not decide.
- `AuditLog`: add `workspaceId?` to `ActivityEntry` / `ActivityRecord`
  (audit is below tenancy: it only stores the id) and an index
  `{ workspaceId: 1, at: -1 }`; a workspace's trail is read with `access.in`.

## 3. Workspaces, members, invitations (a `workspaces` domain)

Its own app (`apps/workspaces`, skill `new-app`, "Another API app") or a
module of `apps/account`; the layer above is what the other apps share.


- `createWorkspace(name)`: the workspace + the caller as `OWNER` / `ACTIVE`.
- `myWorkspaces`: `members.find({ userId: user.id, status: 'ACTIVE' })` ->
  the workspaces with the caller's role.
- `inviteMember(workspaceId, email, role)`: `access.in(..., 'admin')`; a
  row `status: 'INVITED', userId: null`; the e-mail through the notifier
  (`to: [{ userId: null, email, name: null }]`, `email: true`).
- `acceptInvitation(id)`: only when `user.emailVerified` and
  `user.email === member.email` (lowercased); sets `userId`, `ACTIVE`.
- Never remove or demote the last `OWNER`. Each mutation in `audit.ts`.

## 4. Notifications to members

```ts
recipients(workspaceId: string, roles: Role[]) {   // in tenancy: structurally a Recipient
  return this.stores.collection<MemberRecord>('members')
    .find({ workspaceId, status: 'ACTIVE', role: { in: roles } })
    .pipe(map((ms) => ms.map((m) => ({ userId: m.userId, email: m.email, name: m.name }))));
}
// in the domain service, after the change is saved:
switchMap((saved) => this.tenancy.recipients(saved.workspaceId, ['OWNER', 'ADMIN']).pipe(
  switchMap((to) => this.notifier.send({ to, exceptUserId: user.id, language: user.lang,
    facts: { type: 'PROJECT_CHANGED', actor: user.name, subject: saved.title },
    link: `/projects/${saved.id}` })),
  map(() => saved))),
```

Live updates stay per person (`<thing>.<userId>`): publish to each member's
channel, never one workspace channel filtered per socket (skill `subscriptions`).

## 5. Frontend

- `AppState` gains `workspaces` and `workspaceId` (remembered in
  `localStorage`, read once at the edge like the theme); an effect loads
  `myWorkspaces` after `meLoaded`.
- `AppStore.workspace$`: a `WorkspaceContext` `{ workspaceId, role,
  isAdmin, isOwner }`, `distinctUntilChanged(shallowEqual)`. Feature
  effects `switchMap` on it (into `api.watch*`) and pass `workspaceId` as a
  variable - switching workspaces reloads every page. A workspace change is
  told to every member (`LiveChanges.tell(memberIds, ...)`).
- A switcher in `shared/components/app-shell` (the user menu) dispatches
  `workspaceChosen(id)`; no workspace yet -> a "create your workspace" card.
- A guard per role, a `PersonGuard` like `AdminGuard`
  (`core/navigation/guards.ts`): waits for the person (a guest ->
  `/sign-in?next=...`), then for the workspace, and redirects a too-low
  role home. The API refuses anyway.

## 6. Tests

- A spec of `AccessService` over `new MemoryStores()`: member / admin /
  owner, INVITED is not a member, a stranger gets "not found".
- API e2e (`local` entry, `people(api, issuer)`): every resolver works for
  its role, is refused for a lower one, and **a record of a foreign
  workspace answers "not found"** - by id and in lists. Invitation only for
  the verified matching e-mail.
- Playwright: the switcher reloads the page's data; a role sees only its
  navigation.

---
name: subscriptions
description: GraphQL subscriptions end to end - the public api-subscriptions lambda built from the API's source (lambforge.yaml !switch on API_MODE, entry files, modes), NATS pub/sub between the lambdas, per-audience channels, WebSocket auth with the socket's own token, publishing from a service, listening in a store effect, testing with signed tokens and a mocked socket. USE BEFORE adding or changing a subscription, an event a service publishes, the API's modes / entry files, pub/sub or NATS settings, or when events do not arrive, arrive for the wrong user, or the socket is refused.
---

# Subscriptions

Doc: `docs/features/subscriptions.md`. Reference: `noteEvents`
(`apps/api/src/app/notes/notes.events.ts`, `notes.pubsub.controller.ts`,
`apps/frontend/src/app/notes/store/notes-effects.ts`).

## The shape

```
 browser ──HTTPS──► gateway ──► api (private)        mutation -> NotesEvents.publish
    │                                 │
    │                               NATS   subject notes.<userId>
    │                                 ▼
    └────WSS──────► api-subscriptions (public, WebSocket only) ──► the user's sockets
```

One source (`apps/api`), `API_MODE` picks the entry at deploy time
(`lambforge.yaml` `!switch`):

| API_MODE | Lambda / route | Entry | Serves |
|---|---|---|---|
| `local` (default) | - (`gcli start`) | `src/main.ts` | HTTP + WebSocket in ONE process, verifies Bearer tokens |
| `api` | `api` / `api`, private | `src/main.api.ts` | queries + mutations; trusts the gateway's `user` header |
| `subscriptions` | `api-subscriptions` / `subscriptions`, public, GET | `src/main.subscriptions.ts` | subscriptions only |

Each entry imports `src/modes/<mode>.ts` FIRST: the pod never receives
`API_MODE`, the flags are baked into the artifact.

## Add a subscription

1. **Event type** in `<feature>.types.ts` (real object type, descriptions).
2. **Publisher** `<feature>.events.ts`: a channel function per audience
   (`notes.<userId>`, `company.<companyId>.invoices`) and an `@Injectable`
   with one method per event. Ids go through the sanitiser - `.` splits NATS
   tokens, `*` / `>` are wildcards.
3. **Service** publishes after the change is saved
   (`switchMap((note) => this.events.created(ownerId, note))`). A failed
   publish is logged, never a failed mutation.
4. **Controller** `<feature>.pubsub.controller.ts`:

   ```ts
   @Type(new GraphQLNonNull(NoteEventType))
   @Subscribe((self: NotesPubSubController, _args: unknown, context: GraphqlContext) => {
     if (!context?.user || context.user.type === 'GUEST') throw Boom.unauthorized('Sign in required');
     return self.pubsub.asyncIterator(noteEventsChannel(context.user.id));
   })
   @Subscription({}, { description: '...' })
   noteEvents(event: INoteEvent) { return event; }
   ```
   `@Subscribe(self, args, context)` runs once per subscription and picks the
   channel from the VERIFIED user (a tenant channel: check membership here).
   The method shapes each event.
5. **Permission**: `noteEvents: { subscription: { enabled: true } }` in the
   role map (missing = every event is refused).
6. `npm run introspect`, `npm run build:shared`.
7. **Frontend**: `core/providers/<domain>/subscriptions/<name>.subscription.graphql`
   (named: `subscription NoteEvents`), introspect again, then an effect:
   `this.api.listen('note-events.subscription.graphql')` -> an action; the
   reducer applies events **idempotently** (the tab's own change comes back
   as an event, before or after the mutation's answer).
8. **Tests**: service spec (what is published, on which channel), API e2e
   (`subscriptions.e2e-spec.ts`: delivered to its user, not to another,
   refused for a guest), reducer spec, a Playwright case with `state.push`.

## Auth on a socket

- A socket never passes the gateway. The client sends
  `{ authorization: 'Bearer <token>' }` as connection params;
  `auth/subscription-auth.ts` verifies it and its answer is the `context` of
  every subscription on that socket. The `user` header rule never applies.
- A socket is who it was when it connected: the frontend closes it when the
  viewer changes (`ApiProvider.resetSocket()` in the effect).
- The subscriptions lambda refuses every query and mutation
  (`Subscriptions only`, RESOLVER_HOOK) and has no HTTP GraphQL route
  (`skipRouteRegistration`).

## Pub/sub

`PUBSUB=nats` (default) | `memory`. With NATS every replica and both lambdas
share events (`NatsModule.forRoot` with `startupTimeout`: no NATS = no start).
`memory` reaches only sockets of the same process - specs, e2e, or one local
process. Local NATS: `npm run infra`. Deployed: a NATS instance in the
project (marketplace plugin) and `NATS_SERVER_URI` in the `environment`
secret (`nats://nats.<projectId>.svc.cluster.local:4222`).

## Rules

- A channel per audience, never one channel filtered per socket: the broker
  routes, nothing can leak, and a pod does not receive everyone's events.
- Never subscribe to the pub/sub in a constructor or `OnInit` (the runtime
  swaps the engine when the pod specialises): `@Subscription`s are created
  per client and are fine.
- Events are a hint, not the source of truth: the page still loads the list;
  a missed event is repaired by the next load.
- New mode-specific behaviour is a flag set in `src/modes/<mode>.ts`, read in
  `app.constants.ts` - never a variable the pod must be given.

## Deploy

`npm run deploy -- api api-subscriptions` (root) or `npm run deploy:all` in
`apps/api`. Do NOT use `gcli apply` for `apps/api`: it sees `local` and `api`
as the same lambda name and would ship the local entry.

## Debug

| Symptom | Look at |
|---|---|
| The API does not start: NATS timeout | NATS is not running (`npm run infra`), or `NATS_SERVER_URI` |
| Events never arrive when deployed, mutations work | `api` and `api-subscriptions` on different NATS / `PUBSUB=memory` on one of them |
| `Sign in required` on subscribe | the socket connected before a token existed, or `FIREBASE_PROJECT_ID` differs; API log `[auth] rejected token` |
| A user sees events after signing out and in as someone else | the socket was not reset on viewer change |
| An event shows up twice | the reducer is not idempotent |
| `Subscriptions only` | a query / mutation was sent to the subscriptions lambda: `GRAPH_URL` must be the gateway |

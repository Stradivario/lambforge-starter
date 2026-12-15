# The GraphQL contract

**Status:** built 2026-12-02 · **Feature:** `graphql-contract` · skill
`graphql-conventions`.

The API's schema is the single source of the types the whole repo uses. They
are generated from the running API, never written by hand.

## How it works

`npm run introspect` (`apps/api` running on :9000 - every app's module in
one process, so the whole schema) runs two generators:

| Project | Output | Holds |
|---|---|---|
| `api` | `packages/shared/src/introspection/` | `IQuery`, `IMutation`, `ISubscription`, `ITodo`, `ITodoInput`, `INotification`, `IMe`... - used by the API apps and `packages/server` (records, permission maps) and by `packages/shared` |
| `frontend` | `apps/frontend/src/app/@introspection/` | the same types + `DOCUMENTS` (every `.graphql` file, fragments attached) + `documentTypes.ts` (the file names) |

- `schema.strictNullability: true` (`gapi-cli.conf.yml`): a `GraphQLNonNull`
  field is non-optional in the generated type.
- The frontend names documents by file name
  (`this.api.read('todos.query.graphql', ...)`); a typo is a type error.
- The permission maps are typed by `IQuery & IMutation & ISubscription`: a
  resolver that is not in the schema cannot be granted, and a new one shows
  up only after introspection + `npm run build:shared`.
- Records are the generated type + server-only fields
  (`TodoRecord = Omit<ITodo, '__typename' | 'overdue'> & { userId, remindedOn }`).

## Rules

- Never hand-write an interface that mirrors a GraphQL type; never a JSON
  string or a `JSON` scalar; never edit the generated folders (ESLint and
  Prettier ignore them).
- After ANY schema or `.graphql` change: `npm run introspect`,
  `npm run build:shared`, restart the API and Parcel. Commit the generated
  files with the change.
- One contract shape: storage, GraphQL and the UI use the same field names.
- Descriptions on every query, mutation, argument and field: they are also
  the AI assistant's tool documentation (`assistant.md`).

## Files

- `apps/*/src/**/*.types.ts` - each app's hand-built graphql-js types;
  `packages/server/src/**/*.types.ts` and `packages/server/src/changes/` -
  the types two apps serve, defined once (`Notification`, `Change`).
- `apps/api/gapi-cli.conf.yml`, `apps/frontend/gapi-cli.conf.yml`,
  `gapi-cli.conf.yml` (root) - the generators (`introspectionEndpoint`:
  the local API on :9000; on another port change all three, then put them
  back). After a merge run
  `npx nx run-many -t introspect --parallel=1 --skip-nx-cache` - Nx may
  replay `introspect` from its cache.
- `apps/api` serves the schema as a graph at `/voyager` (GraphQL Voyager,
  `@gapi/voyager`, development only - next to `/altair`).
- `apps/frontend/src/app/core/providers/<domain>/{queries,mutations,subscriptions,fragments}/*.graphql`.

## How to debug

| Symptom | Cause |
|---|---|
| A field is `undefined` at runtime though the type has it | stale generated types / documents |
| A permission map does not compile after adding a field | stale introspection: `npm run introspect` + `npm run build:shared` |
| `gapi: command not found` | `npm i -g @gapi/cli` (global only - never a repo dependency) |
| `Trying to hit http://localhost:9000/graphql` hangs | the API is not running (`npx nx start api`) |
| "This data graph is missing a valid configuration" after adding a type | a type two subgraphs serve differs: define it once in `@starter/server` (`apps/api/e2e/composition.e2e-spec.ts`) |

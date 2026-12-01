# The GraphQL contract

**Status:** live 2026-11-30 · **Feature:** `graphql-contract`

The API's schema is the single source of the types the whole repo uses. They
are generated from the running API, never written by hand.

## How it works

`npm run introspect` (API on :9000) runs two generators:

| Project | Output | Holds |
|---|---|---|
| `api` | `packages/shared/src/introspection/` | `IQuery`, `IMutation`, `INote`, `INoteInput`... (used by the API itself, the permission maps and anything in `packages/shared`) |
| `frontend` | `apps/frontend/src/app/@introspection/` | the same types + `DOCUMENTS` (every `.graphql` file, fragments attached) + `DocumentTypes` (the file names) |

- `schema.strictNullability: true` (`gapi-cli.conf.yml`): a `GraphQLNonNull`
  field is non-optional in the generated type.
- The frontend names documents by file name (`'notes.query.graphql'`); a typo
  is a type error.
- The permission maps are typed by `IQuery & IMutation`: a resolver that is
  not in the schema cannot be granted, and a new one shows up only after
  introspection.

## Rules

- Never hand-write an interface that mirrors a GraphQL type; never edit the
  generated folders (ESLint and Prettier ignore them).
- After ANY schema or `.graphql` change: `npm run introspect`,
  `npm run build:shared`, restart the API and Parcel. Commit the generated
  files with the change.
- One contract shape: storage, GraphQL and the UI use the same field names.
- Subscriptions would add `ISubscription`; add it to `Resolvers` in
  `permissions/index.ts` then.

## How to debug

| Symptom | Cause |
|---|---|
| A field is `undefined` at runtime though the type has it | stale generated types / documents |
| `gapi: command not found` | `npm i -g @gapi/cli` (global only - never a repo dependency) |
| `Trying to hit http://localhost:9000/graphql` hangs | the API is not running |

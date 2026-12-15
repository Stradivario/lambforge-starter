## 2026-12-15 - graphql-contract: The local API shows the schema as a graph at /voyager (@gapi/voyager)

**Feature:** graphql-contract · **Type:** tooling

- `apps/api` mounts GraphQL Voyager at `/voyager` in development
  (`VoyagerModule.forRoot({ path: '/voyager', endpointUrl: '/graphql' })`,
  `@gapi/voyager`), next to `/altair`. The lockfile keeps every platform's
  optional packages (checked with `npm ci` like CI).
- Introspection notes: after a merge Nx may replay `introspect` from its
  cache (`npx nx run-many -t introspect --parallel=1 --skip-nx-cache`); on
  another port change all three `gapi-cli.conf.yml`.
- **Test:** `npm start`, open http://localhost:9000/voyager.
- **Debug:** a blank page = not in development (`isDevelopment()`).
- **Verification:** the local API answered `/voyager` with 200 ("GraphQL
  Voyager").

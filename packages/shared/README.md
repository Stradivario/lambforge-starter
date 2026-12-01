# @starter/shared

What the API and the frontend both use:

- `src/introspection/` - GENERATED GraphQL types (`IQuery`, `IMutation`,
  `INote`...). `npm run introspect` (root) with the API running on :9000.
  Never edit by hand, never copy a type out of it.
- `src/<domain>/` - pure rules both sides run (`notes/note-rules.ts`): no
  framework, no `process.env`, no I/O. Unit-tested next to the code
  (`*.spec.ts`, `npx nx test shared`).

`npm run build:shared` after every change here: the API and the frontend
import the built `dist/` (the package's `exports`).

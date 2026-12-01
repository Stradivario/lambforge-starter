---
name: graphql-conventions
description: "@gapi/core GraphQL authoring conventions of this repo - hand-built graphql-js types, NonNull rules, controller/resolver signatures, input types, errors, the generated introspection as the only contract, federation-safe schema rules. USE BEFORE writing or changing a type, query, mutation or argument in apps/api."
---

# GraphQL conventions (`apps/api`)

Reference: `src/app/notes/`. Framework surface: skill `gapi`.

## Types

Object types are **hand-built `graphql-js` values**, in `<feature>.types.ts`:

```ts
export const NoteType = new GraphQLObjectType({
  name: 'Note',
  description: 'A short text note that belongs to the signed-in user',
  fields: {
    id: { type: new GraphQLNonNull(GraphQLString), description: 'Note id' },
  },
});
```

- The schema is built from these, not from TypeScript interfaces: a field
  missing here is invisible to clients.
- **Every type and field has a `description`** - agents and MCP tools read them.
- **Typed end to end**: real object and input types. Never a `GraphQLString`
  holding JSON, never a `JSON` scalar. A map becomes a list of `{ key, value }`.
- `GraphQLNonNull` on a field the API always provides (so the generated type
  is non-optional) and on required inputs / arguments; on the `@Type(...)`
  root when the resolver always returns
  (`@Type(new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(NoteType))))`).
- One contract shape: the stored domain type, the GraphQL type and what the
  UI edits have the same field names. Writing `toInput` / `fromWire` mappers
  means the contract is wrong.

## Controllers

```ts
@Controller()
export class NotesController {
  constructor(private notesService: NotesService) {}

  @Type(new GraphQLNonNull(NoteType))
  @Mutation(
    { input: { type: new GraphQLNonNull(NoteInputType) } },   // argument map
    { description: 'Create a note for the signed-in user' },  // field options
  )
  createNote(_root: unknown, { input }: { input: INoteInput }, context: GraphqlContext) {
    return this.notesService.create(context.user.id, input);
  }
}
```

- `@Type` sits **above** `@Query` / `@Mutation`. Resolvers are
  `(root, args, context)` and return the service's **Observable** as is.
- Thin: unpack, pass `context.user.id`, delegate. Logic, database access and
  owner-scoped queries live in the service / repository.
- Argument and result types are the generated `I*` (`@starter/shared`).
  Scalar-only args (`{ id }`) have no generated type and stay inline.
- Every new field also goes into the permission maps (skill `auth-permissions`).

## Errors

`Boom` (re-exported by `@gapi/core`): `Boom.badRequest` (validation),
`Boom.notFound`, `Boom.forbidden`, `Boom.unauthorized`. The message reaches
the client as the GraphQL error (HTTP 200 - always check `errors`). Write a
sentence the user can act on, naming the thing and the fix.

## After every schema change

`npm run introspect` (API on :9000) -> `npm run build:shared` -> restart the
API and Parcel. The generated types go stale silently otherwise.

## Federation-safe schema (the gateway composes this schema)

- The gateway runs graphql 14: `@deprecated` only on fields and enum values -
  never a `deprecationReason` on an argument or input field. Do not keep
  deprecated arguments; change the API and ship the frontend with it.
- `@include` / `@skip` are not registered by the schema: no conditional
  selections in documents.
- A schema the gateway cannot compose takes the WHOLE API down
  ("This data graph is missing a valid configuration"). Check a schema change
  locally (`{ _service { sdl } }`, the e2e suite) before deploying.

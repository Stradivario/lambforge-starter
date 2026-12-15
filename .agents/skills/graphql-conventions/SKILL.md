---
name: graphql-conventions
description: "@gapi/core GraphQL authoring conventions of this repo - hand-built graphql-js types, NonNull rules, controller/resolver signatures, input types, errors in the caller's language, the generated introspection as the only contract, federation-safe schema rules. USE BEFORE writing or changing a type, query, mutation or argument in an API app (apps/account, admin, todos, notifications, subscriptions) or a type in packages/server."
---

# GraphQL conventions (the API apps)

Reference: `apps/todos/src/todos/` (`todos.types.ts`, `todos.controller.ts`).
An app's own types live in `apps/<app>/src/**/*.types.ts`; a type two apps
serve (a subgraph + `apps/subscriptions`, or two subgraphs) is defined once
in `packages/server/src/**` (`notifier/notification.types.ts`,
`changes/changes.ts`). A change is never its own type with the data: it is
`changed { kind, action, ids }` (skill `subscriptions`).
Framework surface: skill `gapi`.

## Types

Object types are **hand-built `graphql-js` values** in `<domain>.types.ts`:

```ts
export const TodoType = new GraphQLObjectType({
  name: 'Todo',
  description: "One of the signed-in person's todos",
  fields: {
    id: { type: new GraphQLNonNull(GraphQLString), description: 'Todo id' },
    dueDate: { type: GraphQLString, description: 'Due date, YYYY-MM-DD' },
  },
});
export const listOf = (type: GraphQLObjectType) =>
  new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type)));
```

- The schema is built from these, not from TypeScript: a field missing
  here is invisible to clients.
- **Every type, field and argument has a `description`** - the MCP server
  turns them into tool documentation.
- **Typed end to end**: real object and input types. Never a string holding
  JSON, never a `JSON` scalar. A map becomes a list of `{ key, value }`.
- `GraphQLNonNull` on what the API always provides (the generated type is
  then non-optional) and on required inputs; on the `@Type(...)` root when
  the resolver always answers.
- Create and update inputs: one field builder, the update one all-optional
  ("only the fields that change": `TodoInputType` / `TodoUpdateInputType`).
- One shape: the stored record, the GraphQL type and what the UI edits
  share field names. `toInput` / `fromWire` mappers mean the contract is wrong.

## Controllers

```ts
@Controller()
export class TodosController {
  constructor(private service: TodosService) {}

  @Type(new GraphQLNonNull(TodoType))
  @Mutation(
    { input: { type: new GraphQLNonNull(TodoInputType) } },          // arguments
    { description: 'Add a todo (checked with the `todo` form)' },    // field options
  )
  createTodo(_r: unknown, a: { input: ITodoInput }, { user }: GraphqlContext) {
    return this.service.create(user, a.input);
  }
}
```

- `@Type` sits **above** `@Query` / `@Mutation`. Resolvers are
  `(root, args, context)` and return the service's **Observable** as is.
- Thin: unpack, pass `user`, delegate. The owner comes from `context.user`,
  never from an argument.
- Arguments and results use the generated `I*` (`@starter/shared`) with
  `import type`. Scalar-only args (`{ id }`) stay inline.
- The first sentence of the description says when to use it (assistants
  see only that in a tool list).
- Every new field also goes into the permission maps and, for a mutation,
  `auth/permissions/audit.ts` (skill `auth-permissions`).

## Errors

From `@starter/server` (`packages/server/src/base/errors.ts`), always in
the caller's language (`user.lang`):

```ts
throw notFound(user.lang, 'thing.todo');                        // 404-kind
throw refusal(user.lang, 'error.admin-only', undefined, 'forbidden');
return refuse(user.lang, problem);                              // a shared rule's Problem
```

The keys live in `packages/shared/src/i18n/messages.ts`, both languages
(skill `i18n`). A form's own messages come from `validateForm` (skill
`dynamic-forms`). GraphQL errors arrive with HTTP 200 - clients check
`errors`. Write a sentence the person can act on.

## After every schema change

`npm run introspect` (`apps/api` on :9000, every app's module) ->
`npm run build:shared` -> restart the API and Parcel. The generated types go stale silently otherwise.

## Federation-safe schema (the gateway composes it)

- The gateway runs graphql 14: `@deprecated` only on fields and enum values
  - never a `deprecationReason` on an argument or input field.
- `@include` / `@skip` are not registered: no conditional selections.
- A type served by two subgraphs must be IDENTICAL in both: define it once
  in `@starter/server`. A field of `Query` / `Mutation` belongs to ONE
  subgraph (skill `federation-gateway`).
- A schema the gateway cannot compose takes the WHOLE API down ("This data
  graph is missing a valid configuration"). Checked locally on each app's
  own SDL by `apps/api/e2e/composition.e2e-spec.ts` (`npm run e2e:api`)
  before deploying.

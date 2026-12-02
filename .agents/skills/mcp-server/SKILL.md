---
name: mcp-server
description: The app's own MCP server (apps/mcp) - a yaml-only Lambforge lambda that turns curated GraphQL operations of the gateway into tools for an AI assistant; who the assistant is (the caller's token), "people only" refusals via `user.via === 'mcp'` + `error.people-only`, descriptions as tool documentation, connecting Claude or another MCP client. USE BEFORE adding or changing a tool, a resolver description, anything an assistant must not do, when an assistant does not see a field or tool, or when connecting an assistant.
---

# The MCP server (`apps/mcp`)

Platform side: the `lambforge` skill (`mcp-servers.md`). The yaml's header
comment is the operational doc.

`apps/mcp/lambforge.yaml` IS the lambda (no source): `mcp: true`,
`mcpGraph: gateway`, runtime `nodejs-graphql-mcp`. At pod start it
introspects the `gateway` lambda and exposes

- one tool per `mcpOperations` entry - named after the OPERATION (`GetMe`,
  `ListTodos`, `CreateTodo`, `UpdateTodo`, `SetTodoDone`,
  `ListNotifications`, `MyActivity`), its variables = the input schema,
  the schema descriptions = the documentation;
- the built-ins `introspect`, `search`, `validate`, `execute` (ANY operation).

URL: `https://functions.lambforge.com/<your project id>/mcp` (streamable
HTTP; the deploy script also bakes it into the web app as `MCP_URL`).

## Who the assistant is

The caller's `Authorization` header is forwarded to the gateway: the
assistant acts as the signed-in person and can do exactly what that person
can. The lambda holds no secret. `x-lang` is forwarded too
(`mcpForwardHeaders`), so refusals come in the reader's language.

## People only

The yaml is NOT a security boundary (`execute` runs anything). The runtime
stamps `x-lambforge-via: mcp` on every upstream request; the gateway passes
it on; the API sets `context.user.via = 'mcp'` (`auth/auth-context.ts`).
Something an assistant must never do (reveal a secret, delete an account,
pay) is refused IN THE SERVICE, first thing:

```ts
if (user.via === 'mcp') return throwError(() =>
  refusal(user.lang, 'error.people-only', undefined, 'forbidden'));
```

`error.people-only` exists in both languages
(`packages/shared/src/i18n/messages.ts`). Add an e2e case: the same call
with the header `'x-lambforge-via': 'mcp'` on the `local` entry is refused.
Leaving it out of `mcpOperations` is not enough. The starter has no such
operation yet.

## Add / change a tool

1. The resolver: the FIRST sentence of its description says when to use it
   (tool lists show only that); every argument and field described.
2. An entry in `mcpOperations`: one named operation, a verb an agent would
   pick (`List…`, `Get…`, `Create…`, `Set…`), `!` only on truly required
   variables, a lean selection (ids + what a next call needs).
3. `npx gcli validate`, then `npm run deploy -- mcp`. Any schema change also
   needs that redeploy - the schema is read at pod start.
4. Replacing the `todos` example: replace its four tools with your
   domain's; keep `GetMe` (start here) and the notifications / activity ones.

## Connect an assistant

- **Claude Code**: `claude mcp add --transport http <app-name>
  https://functions.lambforge.com/<project id>/mcp --header
  "Authorization: Bearer <Firebase ID token>"`. Claude Desktop / other
  clients: a remote (streamable HTTP) server with the same URL and header.
- The token is the person's own ID token from the app (it expires after an
  hour - the person pastes a fresh one). It never goes into the repo.
- **Lambforge project agent** (the platform chat): Project -> Agents -> a
  new agent with this project's `mcp` lambda. The chat sends the Lambforge
  user's token; the app uses the same accounts project by default, so the
  agent IS that user here.

## Debug

| Symptom | Cause |
|---|---|
| Specialize fails at start | the gateway must answer introspection anonymously (`_service`, `status` in `guest.ts`) or is down |
| A tool misses a new field | redeploy `mcp` |
| Every tool answers "Sign in required" | no / expired token in the client, or a token of another Firebase project |
| A tool does something it should not | refuse it in the service on `user.via === 'mcp'` |
| Dropped sessions | `minScale` must stay >= 1 (`newdeploy`) |

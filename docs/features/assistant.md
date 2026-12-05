# The assistant (MCP server)

**Status:** built 2026-12-02 · **Feature:** `assistant` · lambda `mcp`
(`apps/mcp`) · skill `mcp-server`.

The app as tools for an AI assistant (Claude, the Lambforge project agent,
any MCP client). The assistant signs in as the person who connects it and
can do exactly what that person can - list and add todos, read the
notifications and the activity - and nothing more.

## How it works

`apps/mcp/lambforge.yaml` IS the lambda - there is no source code. The
runtime (`nodejs-graphql-mcp`, Apollo MCP Server) introspects the lambda
named in `mcpGraph` (`gateway`) when its pod starts and exposes:

- one tool per entry of `mcpOperations`, named after the OPERATION, its
  variables = the tool's input, the schema's descriptions (the `description`
  of each `@Query` / `@Mutation` and of every type field in
  `apps/*/src/**/*.types.ts` and `packages/server/src/**/*.types.ts`) = the
  tool's documentation;
- the built-ins `introspect`, `search`, `validate` and `execute` (ANY
  operation of the graph).

| Tool | Operation |
|---|---|
| `GetMe` | `me { viewer { id email name role } firstSeenAt }` - start here |
| `ListTodos` | `todos(openOnly)` |
| `CreateTodo` | `createTodo(input)` |
| `UpdateTodo` | `updateTodo(id, input)` |
| `SetTodoDone` | `setTodoDone(id, done)` |
| `ListNotifications` | `notifications(unreadOnly, limit: 30)` |
| `MyActivity` | `activity(limit)` |

**Who the assistant is.** The client's `Authorization: Bearer <Firebase ID
token>` is forwarded to the gateway, which verifies it like any other call:
the assistant IS that person (USER, or ADMIN for a platform admin). `x-lang`
is forwarded too (`mcpForwardHeaders`), so refusals come in the reader's
language. The lambda holds no secret.

**What it may never do.** The yaml is not the security boundary - `execute`
runs any operation. The MCP runtime stamps `x-lambforge-via: mcp` on every
upstream request; the gateway passes it on (`via()` in
`apps/gateway/src/index.ts`) and the API sets `context.user.via = 'mcp'`
(`auth/auth-context.ts`). A service method that is for people only refuses
on `user.via === 'mcp'` with `error.people-only` ("People only: do this in
the app. An AI assistant can not."). The starter has the message and the
plumbing; no method uses it yet. To keep something for people:

1. In the service: `if (user.via === 'mcp') return throwError(() =>
   refusal(user.lang, 'error.people-only', undefined, 'forbidden'));`
2. An API e2e case that sends `x-lambforge-via: mcp` and expects the refusal.
3. Leaving it out of `mcpOperations` is NOT enough.

## Files

| Path | What |
|---|---|
| `apps/mcp/lambforge.yaml` | the lambda: `mcpGraph`, `mcpForwardHeaders`, `mcpOperations`, scaling |
| `apps/*/src/**/*.types.ts`, `*.controller.ts`, `packages/server/src/**/*.types.ts` | the descriptions = the tool docs |
| `apps/gateway/src/index.ts` | passes `x-lambforge-via` on |
| `packages/server/src/auth/auth-context.ts`, `base/context.ts` | `user.via` |
| `packages/shared/src/i18n/messages.ts` | `error.people-only` (en + bg) |

## Add or change a tool

1. The resolver's description: the FIRST sentence says when to use it (tool
   lists show only that); every argument and field described.
2. An entry in `mcpOperations`: one named operation, a verb an agent would
   pick (`List...`, `Get...`, `Create...`, `Set...`), a lean selection.
3. `npx gcli validate`, then `npm run deploy -- mcp`. Every schema change
   needs that redeploy: the schema is read at pod start.

## Connect

URL: `https://functions.lambforge.com/<projectId>/mcp` (streamable HTTP;
`npm run deploy` prints it).

- **Lambforge project agent**: Project -> Agents -> a new agent with this
  project's MCP lambda. With the default accounts project
  (`FIREBASE_PROJECT_ID`), the Lambforge user's token is a user of the app.
- **Claude Code / another client**:
  `claude mcp add --transport http my-app <url> --header "Authorization: Bearer <ID token>"`.
  The token belongs to the person: they paste it into their own client, never
  into the repo. ID tokens expire after an hour.

## How to test

```bash
npx gcli validate                 # every yaml
npm run e2e:api                   # the operations' fields exist and are allowed (todos, auth)
```

After a deploy: connect a client and call `GetMe`, then `ListTodos`.

## How to debug

| Symptom | Cause |
|---|---|
| The pod does not specialise | the gateway must answer introspection anonymously (`_service`, `status` are GUEST) |
| A tool misses a new field | redeploy `mcp` |
| Every tool answers `Sign in required` | no / expired token in the client, or a token of another Firebase project |
| Dropped sessions | `minScale` must stay >= 1 (`newdeploy`) |

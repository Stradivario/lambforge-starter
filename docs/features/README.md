# Features

Living docs, one per feature (current state). The change history of a
feature is in `docs/changelog.d/` - `node scripts/changelog.mjs render --feature <slug>`.

## Writing a feature doc

One file per feature, `docs/features/<feature>.md`, named by the same
kebab-case slug the changelog uses (`node scripts/changelog.mjs features`). It
describes what is true NOW - history goes in `docs/changelog.d/`. Update it in
the same change as the code.

Outline (drop sections that don't apply):

1. **Header** - status + date, feature slug, one paragraph: what the user gets.
2. **How it works** - the flow, end to end.
3. **Files** - where each part lives (path -> responsibility).
4. **Config / limits** - env vars, timeouts, quotas.
5. **How to test** - exact commands, plus manual steps.
6. **How to debug** - symptom -> where to look.
7. **Security model** - who can do what, what is validated where.
8. **Known limits / next steps.**

## Features

| Feature | Doc | What |
|---|---|---|
| `todos` | [todos.md](todos.md) | The example domain end to end - API, shared rules, form, page, live channel, daily reminder, MCP tools, tests - and how to replace it |
| `account` | [account.md](account.md) | `me` / `viewer`, the `users` record, the audit trail and the map that keeps it complete |
| `notifications` | [notifications.md](notifications.md) | The pipeline (outbox, dispatcher), bell, inbox, e-mail, web push, per-category settings |
| `admin` | [admin.md](admin.md) | The platform admin panel: overview, people, the outbox with redelivery, activity, announcements |
| `assistant` | [assistant.md](assistant.md) | The MCP server: the app as tools for an AI assistant acting as the signed-in person |
| `platform-auth` | [platform-auth.md](platform-auth.md) | Firebase sign-in (two-step verification), roles GUEST / USER / ADMIN / SYSTEM, default-deny permission maps |
| `subscriptions` | [subscriptions.md](subscriptions.md) | The one public WebSocket lambda (`apps/subscriptions`), NATS between the lambdas, per-person channels |
| `federation-gateway` | [federation-gateway.md](federation-gateway.md) | The public gateway: token check at the edge, the private subgraphs (one app each), adding one, the composition check |
| `connection-modules` | [connection-modules.md](connection-modules.md) | MongoDB, NATS, mail and push connect in modules; the document store with its in-memory twin |
| `dynamic-forms` | [dynamic-forms.md](dynamic-forms.md) | Forms defined once in shared: served by the API, validated by both, rendered by `<dynamic-form>` |
| `graphql-contract` | [graphql-contract.md](graphql-contract.md) | The generated introspection as the only API types; documents per domain |
| `i18n` | [i18n.md](i18n.md) | English and Bulgarian on both sides |
| `theming` | [theming.md](theming.md) | Themes, brand by environment variables / runtime config |
| `pwa` | [pwa.md](pwa.md) | The installable app: manifest, icons, service worker (offline, push), install |
| `deployment` | [deployment.md](deployment.md) | Nine lambdas (one app each) in YOUR project, the `environment` secret, one command, CI per changed app |
| `e2e` | [e2e.md](e2e.md) | Jest API e2e against each app's built bundle (+ the composition check, the daily job over NATS); Playwright with mocked GraphQL; the live suite |

The feature `repo` (repo setup, tooling, dependencies) needs no doc.

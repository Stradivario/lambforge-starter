# Features

Living docs, one per feature (current state). The change history of a
feature is in `docs/changelog.d/` - `node scripts/changelog.mjs render --feature <slug>`.

## Writing a feature doc

One file per feature, `docs/features/<feature>.md`, named by the same
kebab-case slug the changelog uses (`node scripts/changelog.mjs features`). It
describes what is true NOW - history goes in `docs/changelog.d/`. Update it in
the same commit as the change.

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

| Feature | Doc | Notes |
|---|---|---|
| `notes` | [notes.md](notes.md) | The worked example: a signed-in user's private notes, end to end. Copy it, then delete it |
| `subscriptions` | [subscriptions.md](subscriptions.md) | Live updates: the public WebSocket lambda built from the API's source (`!switch` on `API_MODE`), NATS between the lambdas, per-user channels |
| `platform-auth` | [platform-auth.md](platform-auth.md) | Firebase sign-in, roles GUEST / USER / ADMIN, default-deny permission maps |
| `federation-gateway` | [federation-gateway.md](federation-gateway.md) | The public gateway: token check at the edge, `user` header to the private API |
| `graphql-contract` | [graphql-contract.md](graphql-contract.md) | The generated introspection as the only API types; documents per provider |
| `connection-modules` | [connection-modules.md](connection-modules.md) | MongoDB and NATS connect in bootstrap factories; no connection = no start; in-memory fallbacks for tests |
| `deployment` | [deployment.md](deployment.md) | Four lambdas, one command, CI on push to main |
| `e2e` | [e2e.md](e2e.md) | Jest API e2e against the built bundle; Playwright with mocked GraphQL |

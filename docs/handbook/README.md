# Handbook

How the system is built and how to work on it. The handbook explains;
`docs/features/*.md` keep the current state of each feature and
`docs/changelog.d/` records every change
(`node scripts/changelog.mjs render --feature <f>`).

| # | Guide | Read it when |
|---|---|---|
| 1 | [Architecture](01-architecture.md) | first - the parts, a request end to end, local vs deployed |
| 2 | [API](02-api.md) | modules, resolvers, services, repositories, RxJS |
| 3 | [Frontend](03-frontend.md) | components, the store loop, documents, session |
| 4 | [Code structure](04-code-structure.md) | before adding a file, module, route or import |
| 5 | [Testing](05-testing.md) | what to test where; writing and running specs and e2e |

Skills (`.agents/skills/<name>/SKILL.md`) are the short checklists an agent
loads before a task; the table is in `AGENTS.md`. Start-up and commands:
`AGENTS.md` and `README.md` (repo root).

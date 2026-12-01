## 2026-11-30 - repo: Lambforge starter - Nx monorepo with API, gateway, frontend, tests and agent docs

**Feature:** repo · **Type:** repo

- The repository is a generic, deployable Lambforge application to clone for
  new products: `apps/api` (`@gapi/core` GraphQL subgraph, private),
  `apps/gateway` (federation gateway auth function), `apps/frontend` (Lit /
  `@rhtml` SPA, static lambda `web`), `packages/shared` (generated GraphQL
  types + shared rules). Patterns come from `legends` (Nx layout, module
  boundaries, connection modules, permission maps, store / screen rules,
  changelog discipline) and `graphql-server-functions` (lambda archetypes,
  skills layout, RxJS-first, the e2e-against-the-bundle harness).
- `notes` is the worked example feature, end to end; sign-in is Firebase with
  roles GUEST / USER / ADMIN and default-deny permission maps
  (`docs/features/`).
- Tooling: one ESLint base with module boundaries (`tools/eslint`), one Jest
  preset (`tools/jest`), Playwright with mocked GraphQL, `scripts/deploy-lambdas.mjs`,
  `tools/setup/rename.mjs`, CI workflows (tests, deploy).
- Agent layer: `AGENTS.md` (canonical), `CLAUDE.md` (thin loader),
  `.agents/skills/` (23 skills, `.claude/skills` is a symlink to it),
  `docs/handbook/`, `docs/features/`.
- The API's mode is its entry file (`src/main.api.ts` deployed,
  `src/main.ts` local) instead of a deploy variable, so the shipped artifact
  cannot start in the mode that distrusts the gateway.
- **Test:** `npm run verify` (lint, typecheck, unit specs, API e2e, changelog
  check) and `npm run e2e:frontend`; `npx gcli validate` for the three
  `lambforge.yaml` files.
- **Debug:** `AGENTS.md` *Pitfalls* lists the failures met while building it
  (lazy provider deps, Parcel reading the root tsconfig for decorators, Jest
  and the ESM `dist/` of `packages/shared`, the pinned Playwright browser).
- **Verification:** on 2026-11-30: lint + typecheck clean in 4 projects;
  unit specs 27 passed (shared 3, api 13, gateway 5, frontend 6); API e2e 9
  passed against `dist/main.js` and `dist/local.js`; Playwright 16 passed
  (8 specs x desktop + phone); `nx build` of all projects; `gcli validate`
  3 files, 0 errors; `npm start` served :9000 and :1234; the API ran against
  a local MongoDB (create / list / delete) and exited 1 against a dead one.
  NOT run: a deploy to a Lambforge project, a real Firebase sign-in in the
  browser.

## 2026-12-05 - repo: Two starters kept in step: starter-sync.json + sync-check against lambforge-starter-simple; browser tests on their own port

**Feature:** repo · **Type:** feat

- `starter-sync.json` + `scripts/sync-check.mjs` (the same script in
  lambforge-starter-simple): the files both starters share - tooling, the
  auth / database layers (`packages/server` here, `apps/api/src/app`
  there), the forms engine, the frontend core, the framework skills.
  `npm run sync:check` compares them with the sibling checked out next to
  this repo; `npm run verify` only warns. AGENTS.md "Two starters": a
  generic change goes to both, an intentional difference leaves the list
  with its reason in the changelog. AGENTS.md points to the simple starter
  for a first app.
- Playwright starts its own Parcel on :1240 with `.e2e-dist` and
  `.parcel-cache-e2e` (`apps/frontend/playwright.config.ts`): it used :1234
  and `.dev-dist`, so it reused - and rebuilt - the developer's `npm start`.
- Comments that named a removed `src/modes/api.ts` (`auth/auth.config.ts`),
  the gateway as the only GraphQL URL (`environment.ts`) and
  `npm run deploy -- frontend` (the target is `web`) are corrected.
- **Test:** `npm run sync:check` (with ../lambforge-starter-simple checked
  out: "123 shared files match"), `npm run e2e:frontend` (no server on :1234
  is touched).
- **Debug:** `[sync] N of M shared files differ` lists them; `--diff` shows
  each difference. Playwright testing the wrong app = something else on
  :1240: `E2E_PORT=<free port>`.
- **Verification:** lint, typecheck, unit specs and the browser suite run
  before the commit (results in the commit's session).

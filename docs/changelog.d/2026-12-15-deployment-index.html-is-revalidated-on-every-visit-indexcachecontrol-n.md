## 2026-12-15 - deployment: index.html is revalidated on every visit (indexCacheControl no-cache); CI runs on pull requests and adds the live browser e2e

**Feature:** deployment · **Type:** fix

- `apps/frontend/lambforge.yaml`: `indexCacheControl: 'no-cache'` -
  `index.html` is revalidated on every visit (stale-while-revalidate served
  the old page and its old lazy chunks once after a deploy).
- `.github/workflows/tests.yml`: runs on pushes to `main` AND pull requests
  to it, a newer run of the branch cancels the older one, and a live
  browser e2e step (`npm run e2e:live`, port 1241); missing reports no
  longer fail the upload.
- Shared with lambforge-starter-simple (`starter-sync.json`): the generic half belongs there too - `npm run sync:check` lists the drift.
- **Test:** CI on the pull request; after a deploy, the first visit shows
  the new site (the network tab: `index.html` 200 / 304, never from cache).
- **Debug:** an old site after a deploy = the yaml lost
  `indexCacheControl`; CI not on a PR = the `pull_request` trigger.
- **Verification:** `npx gcli validate` not run (no project here);
  `npm run e2e:live` green locally (2 passed).

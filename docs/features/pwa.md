# The installable app (PWA)

**Status:** built 2026-12-02 · **Feature:** `pwa` · `apps/frontend`.

The site installs as an app (its own window, home screen / dock), shows an
offline page instead of the browser's error, and receives push
notifications (`notifications.md`).

## Pieces

| Path | What |
|---|---|
| `src/manifest.webmanifest` | id, `start_url` `/`, scope `/`, standalone, theme / background, icons `any` + `maskable`, shortcuts (Todos `/`, Notifications `/notifications`). Linked from `index.html`; Parcel hashes the icons. NOT touched by `tools/setup/rename.mjs` (`.webmanifest` is not in its file list): rename `name` / `short_name` by hand |
| `src/assets/icons/` | rendered by `node scripts/generate-pwa-assets.mjs` (in `apps/frontend`) from `src/static/favicon.svg` with Playwright: icon-48..512, maskable 192/512, apple-touch-icon (180, opaque), badge-96 (push badge) |
| `src/index.html` | the manifest, theme-color, iOS tags (`apple-mobile-web-app-*`, apple-touch-icon) |
| `src/service-worker.ts` | registered in `src/main.ts` (`new URL('service-worker.ts', import.meta.url)` - a literal, so the file name is stable) |
| `src/static/offline.html` | the offline page (copied to dist by the build) |
| `src/app/core/pwa/install.ts` | `beforeinstallprompt` captured at load; `canInstall$`, `install()`, `isInstalled()`, `isIos()` |
| `src/app/core/pwa/push.ts` | permission, subscribe / unsubscribe for web push |

## The service worker

- navigations: the network (a deploy is seen at once); offline -> `/offline.html`
- same-origin scripts, styles, fonts, images, the manifest:
  stale-while-revalidate; an HTML answer for one of them (the static host's
  SPA fallback for a file that no longer exists) is never cached
- the API, `/lambforge-config.json`, other origins: untouched
- `push`: always shows a notification; `notificationclick`: focuses the open
  app and navigates it to the link, or opens a window
- bump `VERSION` to drop the old caches

On localhost it is OFF (it fights Parcel's reload) unless
`localStorage['sw-dev'] = '1'`. A registration failure is kept in
`window.__swError` and shown by the profile page's push card.

## Installing

Chrome / Edge / Android: "Install" on `/profile` (the browser's own prompt;
offered only while the browser allows it). iOS: Share -> Add to Home Screen
(the page says so) - push works on iOS only from the installed app.

## Rebranding

Replace `src/static/favicon.svg`, run `node scripts/generate-pwa-assets.mjs`
in `apps/frontend`, change `name` / `short_name` / colours in the manifest
(skill `theming`).

## Test / debug

- `npm run e2e:live` (push.spec.ts) registers the real service worker and
  delivers a push to it.
- `npx nx e2e frontend -- profile.spec.ts` (push states: no VAPID key, devices).
- DevTools -> Application -> Manifest / Service workers. A stale bundle after
  a deploy: the old worker is replaced at the next navigation
  (`skipWaiting` + `clients.claim`).

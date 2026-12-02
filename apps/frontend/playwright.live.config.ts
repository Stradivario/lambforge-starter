import { defineConfig } from '@playwright/test';

/**
 * LIVE browser e2e: the real app against the REAL API - the built `local`
 * bundle (every domain in one process, in-memory data, in-memory pub/sub)
 * started by `e2e-live/support/global-setup.ts`, with real signed ID tokens
 * from a stand-in token service. No GraphQL mock: what a person clicks goes
 * through the API's permission maps, owner checks and rules.
 *
 * Each test signs in people by name (`e2e-live/support/people.ts`): one
 * browser page per person - a user, a platform admin - so a flow is
 * checked from every side.
 *
 *   npx nx run frontend:e2e-live              (builds the API bundles first)
 *   npx playwright test -c playwright.live.config.ts push.spec.ts
 *
 * Serial on purpose: one API, one shared in-memory database per run; each
 * test signs in its own people (`unique()`) so they never see each other's data.
 */
const PORT = Number(process.env.E2E_PORT ?? 1234);

export default defineConfig({
  testDir: './e2e-live',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  globalSetup: './e2e-live/support/global-setup.ts',
  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: true,
    // the full Chromium in its new headless mode: the old headless shell
    // reports notifications as denied, so push can not be tested there
    channel: 'chromium',
    viewport: { width: 1280, height: 860 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `npx parcel ./src/index.html --port ${PORT} --dist-dir .dev-dist`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

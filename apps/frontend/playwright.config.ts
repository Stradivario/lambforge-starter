import { defineConfig, devices } from '@playwright/test';

/**
 * Browser e2e for the web app: a real dev server, a real browser, and
 * GraphQL MOCKED per test (e2e/support/graphql-mock.ts) - no API, no
 * database, no sign-in, no flakiness. The API has its own e2e suite against
 * the built bundle (apps/api/e2e, Jest).
 *
 * `npm run e2e:frontend` starts Parcel by itself on :1240 (its own dist and
 * cache), or reuses one already running there. One area: `npx nx e2e frontend -- todos.spec.ts
 * --project=desktop`. Failures leave a trace in test-results/
 * (`npx playwright show-trace <trace.zip>`).
 */
// NOT 1234: that is the developer's own `npm start`, which must never be
// reused nor rebuilt by the tests
const PORT = Number(process.env.E2E_PORT ?? 1240);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Skipped when E2E_BASE_URL points at a deployed site.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // its OWN output and cache: sharing `.dev-dist` / the root
        // `.parcel-cache` with `npm start` would make the developer's server
        // serve (and rebuild from) the test build
        command: `npx parcel ./src/index.html --port ${PORT} --dist-dir .e2e-dist --cache-dir .parcel-cache-e2e`,
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    // Phone width finds overflow and wrapping bugs a desktop run never shows.
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
});

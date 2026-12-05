/**
 * Settings of the web app, from two places:
 *
 *  1. BUILD TIME - Parcel inlines `process.env.X` when the bundle is built
 *     (`npm run deploy -- web` sets the URLs and the branding for the project).
 *  2. RUN TIME   - `/lambforge-config.json`, fetched before the app starts.
 *     One build can be served under several addresses / brands: the static
 *     lambda ships `{}`, a copy of the site ships its own file. A key in it
 *     wins over the build.
 *
 * Everything here ships to the browser: never a secret.
 */
export const isDevelopment = () => process.env.NODE_ENV === 'development';

const RUNTIME_KEYS = [
  'GRAPH_URL',
  'GRAPH_WS_URL',
  'MCP_URL',
  'APP_NAME',
  'APP_TAGLINE',
  'APP_LOGO_URL',
  'APP_THEME',
  'APP_THEMES',
  'APP_PRIMARY',
  'APP_LANG',
] as const;
type RuntimeKey = (typeof RUNTIME_KEYS)[number];

/** Read synchronously: `ENVIRONMENT` must be complete before any module uses it. */
function runtimeConfig(): Partial<Record<RuntimeKey, string>> {
  // development uses its own URLs; specs and e2e have no such file
  if (
    typeof XMLHttpRequest === 'undefined' ||
    location.hostname === 'localhost'
  ) {
    return {};
  }
  try {
    const request = new XMLHttpRequest();
    request.open('GET', '/lambforge-config.json', false);
    request.send();
    if (request.status !== 200) return {};
    const json = JSON.parse(request.responseText) as Record<string, unknown>;
    return Object.fromEntries(
      RUNTIME_KEYS.filter(
        (key) => typeof json[key] === 'string' && json[key],
      ).map((key) => [key, json[key] as string]),
    );
  } catch {
    return {};
  }
}

const RUNTIME = runtimeConfig();

export const ENVIRONMENT = {
  /**
   * The GraphQL endpoint. Local: the API itself (it verifies the Bearer
   * token). Deployed: set by scripts/deploy-lambdas.mjs - the public lambda
   * that answers GraphQL (`.../<projectId>/gateway` behind a federation
   * gateway, `.../<projectId>/api` with one public API lambda).
   */
  GRAPH_URL:
    RUNTIME.GRAPH_URL ||
    process.env.GRAPH_URL ||
    'http://localhost:9000/graphql',
  /**
   * WebSocket endpoint for GraphQL subscriptions (the socket opens with the
   * first subscription). A federation gateway does not proxy WebSockets.
   * Local: the API itself. Deployed: set by scripts/deploy-lambdas.mjs - the
   * public lambda that serves subscriptions (`.../subscriptions` with a
   * gateway, `.../api` with one public API lambda).
   */
  GRAPH_WS_URL:
    RUNTIME.GRAPH_WS_URL ||
    process.env.GRAPH_WS_URL ||
    'ws://localhost:9000/subscriptions',
  /** The app's MCP server for AI assistants (deploy-lambdas passes it; show
   * it where people connect an assistant - skill `mcp-server`). */
  MCP_URL: RUNTIME.MCP_URL || process.env.MCP_URL || '',

  // --- branding: the same build is another product with other values ---
  /** Shown in the header, the page title and the sign-in card. */
  APP_NAME: RUNTIME.APP_NAME || process.env.APP_NAME || 'Lambforge starter',
  /** One line under the name on the sign-in page (empty = the built-in one). */
  APP_TAGLINE: RUNTIME.APP_TAGLINE || process.env.APP_TAGLINE || '',
  /** An image instead of the built-in mark (a URL or a path of the site). */
  APP_LOGO_URL: RUNTIME.APP_LOGO_URL || process.env.APP_LOGO_URL || '',
  /** The theme a new visitor gets (an id of core/theme THEMES). */
  APP_THEME: RUNTIME.APP_THEME || process.env.APP_THEME || '',
  /** Comma-separated theme ids the picker offers (empty = all). */
  APP_THEMES: RUNTIME.APP_THEMES || process.env.APP_THEMES || '',
  /** A brand colour that replaces `--primary` in every theme, e.g. #0f766e. */
  APP_PRIMARY: RUNTIME.APP_PRIMARY || process.env.APP_PRIMARY || '',
  /** The language a new visitor gets: bg or en (default: the browser's). */
  APP_LANG: RUNTIME.APP_LANG || process.env.APP_LANG || '',
};

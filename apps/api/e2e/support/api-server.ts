import { ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';

import { connectSocket } from './subscription-client';

/**
 * The e2e harness: runs the BUILT bundle (`dist/main.js` - the artifact that
 * ships, not the TypeScript source) as a real server on a free port and talks
 * GraphQL to it over HTTP. Hermetic: in-memory persistence and pub/sub, no
 * internet, no MongoDB, no NATS. Behaviour is switched with environment variables, so every knob a
 * suite needs must stay env-driven.
 *
 *   const api = await startApi('api');
 *   const { data, errors } = await api.graphql('{ viewer { role } }', {}, asUser('ada'));
 *   await api.stop();
 */
const DIST = join(__dirname, '..', '..', 'dist');

/**
 * Which built entry to run (lambforge.yaml explains the modes):
 *   api           - what the private `api` lambda runs: every domain,
 *                   trusting the `user` header (what the gateway forwards)
 *   subscriptions - what lambda `subscriptions` runs: WebSocket only
 *   local         - `gcli start`: every domain, HTTP + WebSocket, verifies
 *                   Bearer tokens. With in-memory persistence a flow that
 *                   crosses domains runs here (one process = one memory).
 */
export type Entry = 'api' | 'subscriptions' | 'local';
const BUNDLES: Record<Entry, string> = {
  api: join(DIST, 'api.js'),
  subscriptions: join(DIST, 'subscriptions.js'),
  local: join(DIST, 'local.js'),
};

export interface GraphqlResult<T = Record<string, unknown>> {
  status: number;
  data: T | null;
  errors?: { message: string; path?: string[] }[];
}

export interface ApiServer {
  url: string;
  /** The subscriptions endpoint (support/subscription-client.ts). */
  wsUrl: string;
  /** The `{ data, errors }` envelope - GraphQL errors arrive with HTTP 200. */
  graphql<T = Record<string, unknown>>(
    query: string,
    variables?: Record<string, unknown>,
    headers?: Record<string, string>,
  ): Promise<GraphqlResult<T>>;
  stop(): Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

/** The identity the gateway forwards as the `user` header (apps/gateway). */
export const asUser = (
  id: string,
  extra: Record<string, unknown> = {},
): Record<string, string> => ({
  user: JSON.stringify({
    user_id: id,
    email: `${id}@example.com`,
    email_verified: true,
    name: id,
    ...extra,
  }),
});

export async function startApi(
  entry: Entry,
  env: Record<string, string> = {},
): Promise<ApiServer> {
  const bundle = BUNDLES[entry];
  if (!existsSync(bundle)) {
    throw new Error(
      `${bundle} is missing - \`npx nx e2e api\` builds both entries first`,
    );
  }
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/graphql`;
  const wsUrl = `ws://127.0.0.1:${port}/subscriptions`;
  let output = '';
  const child: ChildProcess = spawn(process.execPath, [bundle], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      PERSISTENCE: 'memory',
      PUBSUB: 'memory',
      GRAPHQL_API_PORT: String(port),
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (d) => (output += d));
  child.stderr?.on('data', (d) => (output += d));
  let exited: number | null = null;
  child.once('exit', (code) => (exited = code ?? 1));

  const graphql: ApiServer['graphql'] = async (
    query,
    variables = {},
    headers = {},
  ) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ query, variables }),
    });
    const body = (await res.json()) as Omit<GraphqlResult, 'status'>;
    return { status: res.status, ...body } as never;
  };

  const stop = () =>
    new Promise<void>((resolve) => {
      if (exited !== null) return resolve();
      child.once('exit', () => resolve());
      child.kill('SIGKILL');
    });

  // Ready when the schema answers (the probe the gateway itself sends); the
  // WebSocket-only entry has no HTTP route, so a socket must be accepted.
  const ready = async () => {
    if (entry !== 'subscriptions') {
      const probe = await graphql('{ _service { sdl } }');
      return probe.status === 200 && !!probe.data;
    }
    (await connectSocket(wsUrl)).close();
    return true;
  };
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (exited !== null) {
      throw new Error(`the API exited with code ${exited}:\n${output}`);
    }
    try {
      if (await ready()) break;
    } catch {
      // not listening yet
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`the API did not start in 30 s:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  return { url, wsUrl, graphql, stop };
}

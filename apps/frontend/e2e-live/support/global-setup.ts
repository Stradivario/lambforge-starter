import { ChildProcess, spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { generateVAPIDKeys } from 'web-push';

/**
 * Starts what the live suite talks to and tears it down at the end:
 *  - a token service: a key pair, its JWKS (what the API verifies against
 *    instead of Google's) and GET /token?uid=..&verified=0|1 that signs an ID
 *    token exactly like Firebase's (issuer, audience, expiry);
 *  - the API: `apps/api/dist/local.js` - the BUILT bundle, every domain,
 *    in-memory data and pub/sub, the scheduler's key set.
 * Where they listen is written to `.live.json` for the tests.
 */
export const PROJECT = 'live-e2e';
export const SERVICE_KEY = 'live-e2e-service-key';
export const ADMIN_EMAIL = 'root@example.com';
export const STATE_FILE = join(__dirname, '.live.json');
const BUNDLE = join(__dirname, '..', '..', '..', 'api', 'dist', 'local.js');

const listen = (server: Server) =>
  new Promise<number>((ok) =>
    server.listen(0, '127.0.0.1', () =>
      ok((server.address() as AddressInfo).port),
    ),
  );

const freePort = async () => {
  const server = createServer();
  const port = await listen(server);
  await new Promise<void>((ok) => server.close(() => ok()));
  return port;
};

export default async function globalSetup() {
  if (!existsSync(BUNDLE)) {
    throw new Error(
      `${BUNDLE} is missing - build it: (cd apps/api && npm run build:e2e)`,
    );
  }
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'live', alg: 'RS256' };
  const tokens = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    res.setHeader('content-type', 'application/json');
    if (url.pathname !== '/token') {
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }
    const uid = url.searchParams.get('uid') ?? 'nobody';
    const email = url.searchParams.get('email') ?? `${uid}@example.com`;
    new SignJWT({
      email,
      email_verified: url.searchParams.get('verified') !== '0',
      name: url.searchParams.get('name') ?? uid,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'live' })
      .setSubject(uid)
      .setIssuer(`https://securetoken.google.com/${PROJECT}`)
      .setAudience(PROJECT)
      .setIssuedAt()
      .setExpirationTime('2h')
      .sign(privateKey)
      .then((token) => res.end(JSON.stringify({ token })));
  });
  const tokenPort = await listen(tokens);

  // a free port for the API (closed again before the API takes it)
  const apiPort = await freePort();
  let output = '';
  const api: ChildProcess = spawn(process.execPath, [BUNDLE], {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      PERSISTENCE: 'memory',
      PUBSUB: 'memory',
      GRAPHQL_API_PORT: String(apiPort),
      FIREBASE_JWKS_URL: `http://127.0.0.1:${tokenPort}/jwks`,
      FIREBASE_PROJECT_ID: PROJECT,
      SERVICE_KEY,
      PLATFORM_ADMIN_EMAIL: ADMIN_EMAIL,
      APP_URL: 'http://localhost:1234',
      // the push test's stand-in push service has a self-signed certificate
      NODE_TLS_REJECT_UNAUTHORIZED: '0',
      // real web push: a fresh key pair per run (the browser subscribes with it)
      ...(() => {
        const vapid = generateVAPIDKeys();
        return {
          WEB_PUSH_VAPID_PUBLIC_KEY: vapid.publicKey,
          WEB_PUSH_VAPID_PRIVATE_KEY: vapid.privateKey,
          WEB_PUSH_SUBJECT: 'mailto:e2e@example.com',
        };
      })(),
      REMINDER_DAYS: '3',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  api.stdout?.on('data', (d) => (output += d));
  api.stderr?.on('data', (d) => (output += d));

  const graphUrl = `http://127.0.0.1:${apiPort}/graphql`;
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (api.exitCode !== null) {
      throw new Error(`the API exited:\n${output}`);
    }
    const ok = await fetch(graphUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ status { status } }' }),
    })
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) break;
    if (Date.now() > deadline) {
      api.kill('SIGKILL');
      throw new Error(`the API did not start in 30 s:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  writeFileSync(
    STATE_FILE,
    JSON.stringify({
      graphUrl,
      wsUrl: `ws://127.0.0.1:${apiPort}/subscriptions`,
      tokenUrl: `http://127.0.0.1:${tokenPort}/token`,
      serviceKey: SERVICE_KEY,
    }),
  );

  return async () => {
    api.kill('SIGKILL');
    await new Promise<void>((ok) => tokens.close(() => ok()));
  };
}

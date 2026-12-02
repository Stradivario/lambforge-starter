import { execFileSync } from 'node:child_process';
import { createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, Server } from 'node:https';
import { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ece = require('http_ece') as {
  decrypt(
    buffer: Buffer,
    params: { version: string; privateKey: unknown; authSecret: string },
  ): Buffer;
};

/**
 * A stand-in for a browser's push service (FCM, Mozilla's autopush): an
 * HTTPS endpoint the API's web-push POSTs to, and a subscription made the
 * way a browser makes one (a P-256 key pair + an auth secret) - so the test
 * decrypts exactly what a device would receive.
 */
export interface PushService {
  /** What a browser's PushSubscription.toJSON() would give the app. */
  subscription: { endpoint: string; p256dh: string; auth: string };
  /** The next push received, decrypted. */
  next(
    timeoutMs?: number,
  ): Promise<{ payload: unknown; headers: Record<string, unknown> }>;
  stop(): Promise<void>;
}

const b64url = (b: Buffer) => b.toString('base64url');

export async function startPushService(): Promise<PushService> {
  const dir = mkdtempSync(join(tmpdir(), 'push-'));
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-nodes',
      '-keyout',
      join(dir, 'key.pem'),
      '-out',
      join(dir, 'cert.pem'),
      '-subj',
      '/CN=localhost',
      '-days',
      '1',
    ],
    { stdio: 'ignore' },
  );
  const keys = createECDH('prime256v1');
  keys.generateKeys();
  const auth = randomBytes(16);
  const received: { payload: unknown; headers: Record<string, unknown> }[] = [];
  const waiting: ((r: (typeof received)[number]) => void)[] = [];

  const server: Server = createServer(
    {
      key: readFileSync(join(dir, 'key.pem')),
      cert: readFileSync(join(dir, 'cert.pem')),
    },
    (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const plain = ece.decrypt(Buffer.concat(chunks), {
          version: 'aes128gcm',
          privateKey: keys,
          authSecret: b64url(auth),
        });
        const item = {
          payload: JSON.parse(plain.toString('utf8')),
          headers: req.headers,
        };
        const w = waiting.shift();
        if (w) w(item);
        else received.push(item);
        res.statusCode = 201;
        res.end();
      });
    },
  );
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;

  return {
    subscription: {
      endpoint: `https://127.0.0.1:${port}/push/${b64url(randomBytes(8))}`,
      p256dh: b64url(keys.getPublicKey()),
      auth: b64url(auth),
    },
    next: (timeoutMs = 10_000) =>
      received.length
        ? Promise.resolve(received.shift()!)
        : new Promise((ok, fail) => {
            const timer = setTimeout(
              () => fail(new Error('no push received')),
              timeoutMs,
            );
            waiting.push((r) => {
              clearTimeout(timer);
              ok(r);
            });
          }),
    stop: () =>
      new Promise((ok) =>
        server.close(() => {
          rmSync(dir, { recursive: true, force: true });
          ok();
        }),
      ),
  };
}

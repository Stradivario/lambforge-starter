import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { ApiServer, asUser, startApi } from './support/api-server';
import { connectSocket, settle } from './support/subscription-client';
import { startTokenIssuer, TokenIssuer } from './support/token-issuer';

/**
 * The DEPLOYED shape of the notification pipeline: four lambdas, one
 * MongoDB, one NATS. `account` records the person, `admin` causes a notice
 * (the outbox row + a nudge on the central subject), `notifications` claims
 * and delivers it (the inbox + the person's live channel), `subscriptions`
 * pushes it to the socket it holds.
 *
 * Needs a real NATS and MongoDB - skipped without them:
 *   E2E_NATS_URI=nats://localhost:4222 E2E_MONGO_URI=mongodb://localhost:27017 npx nx e2e api
 * (`npm run infra` starts NATS; the database is a fresh one per run.)
 */
const NATS = process.env.E2E_NATS_URI;
const MONGO = process.env.E2E_MONGO_URI;
const maybe = NATS && MONGO ? describe : describe.skip;

maybe('the notification pipeline across lambdas (NATS + MongoDB)', () => {
  let issuer: TokenIssuer;
  let account: ApiServer;
  let admin: ApiServer;
  let notifications: ApiServer;
  let subscriptions: ApiServer;
  const database = `starter-e2e-${randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    issuer = await startTokenIssuer();
    const shared = {
      PUBSUB: 'nats',
      NATS_SERVER_URI: NATS as string,
      PERSISTENCE: 'mongo',
      MONGO_URI: `${MONGO}/${database}`,
      PLATFORM_ADMIN_EMAIL: 'boss@example.com',
      ...issuer.env,
    };
    [account, admin, notifications, subscriptions] = await Promise.all([
      startApi('account', shared),
      startApi('admin', shared),
      startApi('notifications', shared),
      startApi('subscriptions', shared),
    ]);
  }, 60_000);
  afterAll(async () => {
    await Promise.all(
      [account, admin, notifications, subscriptions].map((a) => a?.stop()),
    );
    await issuer?.stop();
    // in a plain Node process: the driver refuses Jest's environment
    execFileSync(process.execPath, [
      '-e',
      `const { MongoClient } = require('mongodb');
       MongoClient.connect(process.argv[1])
         .then((c) => c.db(process.argv[2]).dropDatabase().then(() => c.close()));`,
      MONGO as string,
      database,
    ]);
  });

  it('an announcement made on `admin` reaches the inbox and the socket through `notifications`', async () => {
    // Ana signed in once (her account is recorded), her socket is elsewhere
    const ana = asUser('ana', { name: 'Ana' });
    await account.graphql('{ me { viewer { id } } }', {}, ana);
    const socket = await connectSocket(
      subscriptions.wsUrl,
      (await issuer.bearer('ana')).authorization,
    );
    const live = socket.subscribe(
      'subscription { notificationReceived { type subject detail } }',
    );
    await settle();

    const boss = asUser('boss', { name: 'Boss' });
    const sent = await admin.graphql<{ adminAnnounce: number }>(
      'mutation ($input: AnnouncementInput!) { adminAnnounce(input: $input) }',
      {
        input: {
          audience: 'ONE',
          userId: 'ana',
          title: 'Maintenance',
          body: 'Tonight 22:00',
        },
      },
      boss,
    );
    expect(sent.data).toEqual({ adminAnnounce: 1 });

    expect(await live.next(10_000)).toEqual({
      data: {
        notificationReceived: {
          type: 'ANNOUNCEMENT',
          subject: 'Maintenance',
          detail: 'Tonight 22:00',
        },
      },
    });
    const inbox = await notifications.graphql<{
      notifications: { items: { type: string }[] };
    }>('{ notifications { items { type } } }', {}, ana);
    expect(inbox.data!.notifications.items).toEqual([{ type: 'ANNOUNCEMENT' }]);
    socket.close();
  }, 30_000);
});

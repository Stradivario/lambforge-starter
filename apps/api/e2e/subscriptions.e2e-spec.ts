import { ApiServer, asUser, startApi } from './support/api-server';
import { CREATE_TODO, people, SET_DONE, uid } from './support/scenario';
import { connectSocket, settle } from './support/subscription-client';
import { startTokenIssuer, TokenIssuer } from './support/token-issuer';

const RECEIVED = 'subscription { notificationReceived { type subject read } }';
const CHANGED = 'subscription { changed { kind action ids } }';

/**
 * Live notifications end to end, with REAL signed tokens
 * (support/token-issuer.ts) over a real WebSocket.
 */
describe('subscriptions', () => {
  let issuer: TokenIssuer;
  beforeAll(async () => {
    issuer = await startTokenIssuer();
  });
  afterAll(() => issuer?.stop());

  describe('the local entry: HTTP + WebSocket in one process', () => {
    let api: ApiServer;
    beforeAll(async () => {
      api = await startApi('local', issuer.env);
    });
    afterAll(() => api?.stop());

    it('"this todo changed, by id" reaches the person\'s devices - and nobody else', async () => {
      const as = people(api, issuer);
      const [ada, bob] = [uid('ada'), uid('bob')];
      const socketOf = async (who: string) =>
        connectSocket(api.wsUrl, (await issuer.bearer(who)).authorization);
      const adaPhone = await socketOf(ada);
      const bobPhone = await socketOf(bob);
      const forAda = adaPhone.subscribe(CHANGED);
      const forBob = bobPhone.subscribe(CHANGED);
      await settle();

      const { createTodo } = await as(ada)<{ createTodo: { id: string } }>(
        CREATE_TODO,
        { input: { title: 'Renew the domain' } },
      );
      await as(ada)(SET_DONE, { id: createTodo.id, done: true });
      await settle(300);
      // only kinds and ids - never the todo itself; the audit's line too
      const changes = forAda.received.map((r) => r.data?.changed);
      expect(changes).toContainEqual({
        kind: 'Todo',
        action: 'CREATED',
        ids: [createTodo.id],
      });
      expect(changes).toContainEqual({
        kind: 'Todo',
        action: 'UPDATED',
        ids: [createTodo.id],
      });
      expect(changes).toContainEqual(
        expect.objectContaining({ kind: 'Activity', action: 'CREATED' }),
      );
      expect(forBob.received).toEqual([]);
      adaPhone.close();
      bobPhone.close();
    });

    it('a notification arrives live in the bell of the person it is for', async () => {
      const ada = uid('ada');
      const socket = await connectSocket(
        api.wsUrl,
        (await issuer.bearer(ada)).authorization,
      );
      const bell = socket.subscribe(RECEIVED);
      await settle();
      await people(api, issuer)(ada)('mutation { sendTestNotification }');
      expect(await bell.next()).toEqual({
        data: {
          notificationReceived: { type: 'TEST', subject: null, read: false },
        },
      });
      socket.close();
    });

    it.each([
      ['no token', undefined],
      ['a token that is not a JWT', 'Bearer not-a-jwt'],
    ])('refuses to subscribe with %s', async (_name, authorization) => {
      const socket = await connectSocket(api.wsUrl, authorization);
      const result = await socket.subscribe(RECEIVED).next();
      expect(result.errors?.[0].message).toBe('Sign in required');
      socket.close();
    });

    it.each([
      ['expired', { exp: Math.floor(Date.now() / 1000) - 60 }],
      ['issued for another project', { aud: 'someone-else' }],
    ])('refuses a token that is %s', async (_name, claims) => {
      const token = await issuer.token('ada', claims);
      const socket = await connectSocket(api.wsUrl, `Bearer ${token}`);
      const result = await socket.subscribe(RECEIVED).next();
      expect(result.errors?.[0].message).toBe('Sign in required');
      socket.close();
    });
  });

  describe('the subscriptions entry (public, WebSocket only)', () => {
    let api: ApiServer;
    beforeAll(async () => {
      api = await startApi('subscriptions', issuer.env);
    });
    afterAll(() => api?.stop());

    it('has no HTTP GraphQL route', async () => {
      const res = await fetch(api.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ viewer { role } }' }),
      });
      expect(res.status).toBe(404);
    });

    it('accepts a signed-in subscription', async () => {
      const socket = await connectSocket(
        api.wsUrl,
        (await issuer.bearer('ada')).authorization,
      );
      const events = socket.subscribe(RECEIVED);
      await settle(400);
      expect(events.received).toEqual([]); // subscribed, nothing refused
      socket.close();
    });

    it('never trusts a `user` connection param', async () => {
      const socket = await connectSocket(api.wsUrl);
      // what a forged client would try: the gateway's header as a param
      const events = socket.subscribe(RECEIVED, asUser('ada'));
      expect((await events.next()).errors?.[0].message).toBe(
        'Sign in required',
      );
      socket.close();
    });

    it('refuses queries and mutations sent over the socket', async () => {
      const socket = await connectSocket(
        api.wsUrl,
        (await issuer.bearer('ada')).authorization,
      );
      const query = await socket
        .subscribe('{ notifications { unread } }')
        .next();
      // its schema has no queries (apps/subscriptions): refused by validation
      expect(query.errors?.[0].message).toMatch(/Cannot query field/);
      const mutation = await socket
        .subscribe('mutation { markAllNotificationsRead }')
        .next();
      expect(mutation.errors?.[0].message).toBe(
        'Schema is not configured to execute mutation operation.',
      );
      socket.close();
    });
  });
});

import { ApiServer, asUser, startApi } from './support/api-server';
import { connectSocket, settle } from './support/subscription-client';
import { startTokenIssuer, TokenIssuer } from './support/token-issuer';

const NOTE_EVENTS =
  'subscription { noteEvents { type noteId note { title } } }';
const CREATE = `mutation ($input: NoteInput!) { createNote(input: $input) { id } }`;
const DELETE = 'mutation ($id: String!) { deleteNote(id: $id) }';

/**
 * Subscriptions end to end, with REAL signed tokens (support/token-issuer.ts)
 * over a real WebSocket.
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

    it('delivers a user’s own note events, live', async () => {
      const ada = await issuer.bearer('ada');
      const socket = await connectSocket(api.wsUrl, ada.authorization);
      const events = socket.subscribe(NOTE_EVENTS);
      await settle();

      const created = await api.graphql<{ createNote: { id: string } }>(
        CREATE,
        { input: { title: 'Payroll' } },
        ada,
      );
      const id = created.data!.createNote.id;
      expect(await events.next()).toEqual({
        data: {
          noteEvents: {
            type: 'CREATED',
            noteId: id,
            note: { title: 'Payroll' },
          },
        },
      });

      await api.graphql(DELETE, { id }, ada);
      expect(await events.next()).toEqual({
        data: { noteEvents: { type: 'DELETED', noteId: id, note: null } },
      });
      socket.close();
    });

    it('never delivers another user’s events', async () => {
      const linus = await connectSocket(
        api.wsUrl,
        (await issuer.bearer('linus')).authorization,
      );
      const events = linus.subscribe(NOTE_EVENTS);
      await settle();

      await api.graphql(
        CREATE,
        { input: { title: 'private' } },
        await issuer.bearer('ada'),
      );
      await settle(400);
      expect(events.received).toEqual([]);
      linus.close();
    });

    it.each([
      ['no token', undefined],
      ['a token that is not a JWT', 'Bearer not-a-jwt'],
    ])('refuses to subscribe with %s', async (_name, authorization) => {
      const socket = await connectSocket(api.wsUrl, authorization);
      const result = await socket.subscribe(NOTE_EVENTS).next();
      expect(result.errors?.[0].message).toBe('Sign in required');
      socket.close();
    });

    it.each([
      ['expired', { exp: Math.floor(Date.now() / 1000) - 60 }],
      ['issued for another project', { aud: 'someone-else' }],
    ])('refuses a token that is %s', async (_name, claims) => {
      const token = await issuer.token('ada', claims);
      const socket = await connectSocket(api.wsUrl, `Bearer ${token}`);
      const result = await socket.subscribe(NOTE_EVENTS).next();
      expect(result.errors?.[0].message).toBe('Sign in required');
      socket.close();
    });

    it('turns a valid token into a USER over HTTP too', async () => {
      const result = await api.graphql(
        '{ viewer { id role email } }',
        {},
        await issuer.bearer('ada'),
      );
      expect(result.data).toEqual({
        viewer: { id: 'ada', role: 'USER', email: 'ada@example.com' },
      });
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
      const events = socket.subscribe(NOTE_EVENTS);
      await settle(400);
      expect(events.received).toEqual([]); // subscribed, nothing refused
      socket.close();
    });

    it('never trusts a `user` connection param', async () => {
      const socket = await connectSocket(api.wsUrl);
      // what a forged client would try: the gateway's header as a param
      const events = socket.subscribe(NOTE_EVENTS, asUser('ada'));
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
      const query = await socket.subscribe('{ notes { id } }').next();
      expect(query.errors?.[0].message).toBe('Subscriptions only');
      socket.close();
    });
  });

  /**
   * The deployed shape: `api` publishes, `api-subscriptions` delivers, NATS
   * in between. Needs a NATS server, so it runs only when asked:
   *   E2E_NATS_URI=nats://localhost:4222 npm run e2e:api
   */
  const nats = process.env.E2E_NATS_URI;
  (nats ? describe : describe.skip)('two lambdas over NATS', () => {
    let api: ApiServer;
    let subscriptions: ApiServer;
    beforeAll(async () => {
      const env = { ...issuer.env, PUBSUB: 'nats', NATS_SERVER_URI: nats! };
      [api, subscriptions] = await Promise.all([
        startApi('api', env),
        startApi('subscriptions', env),
      ]);
    });
    afterAll(() => Promise.all([api?.stop(), subscriptions?.stop()]));

    it('an event published by `api` reaches a socket on `api-subscriptions`', async () => {
      const uid = `ada-${Date.now()}`;
      const socket = await connectSocket(
        subscriptions.wsUrl,
        (await issuer.bearer(uid)).authorization,
      );
      const events = socket.subscribe(NOTE_EVENTS);
      await settle(500);

      // the gateway's call to the private subgraph
      const created = await api.graphql<{ createNote: { id: string } }>(
        CREATE,
        { input: { title: 'over NATS' } },
        asUser(uid),
      );
      expect(await events.next()).toEqual({
        data: {
          noteEvents: {
            type: 'CREATED',
            noteId: created.data!.createNote.id,
            note: { title: 'over NATS' },
          },
        },
      });
      socket.close();
    });
  });
});

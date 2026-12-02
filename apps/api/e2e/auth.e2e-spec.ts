import { ApiServer, asUser, startApi } from './support/api-server';

/**
 * Authorization end to end. Default deny: a resolver that is not in a role's
 * permission map (src/app/auth/permissions) is refused. New resolvers that
 * need a role get a case here.
 */
describe('auth', () => {
  describe('a deployed subgraph, behind the gateway', () => {
    let api: ApiServer;
    beforeAll(async () => {
      api = await startApi('api', {
        PLATFORM_ADMIN_EMAIL: 'boss@example.com',
      });
    });
    afterAll(() => api?.stop());

    it('answers the probes and viewer without a user', async () => {
      const result = await api.graphql(
        '{ status { status } _service { sdl } viewer { id role } }',
      );
      expect(result.errors).toBeUndefined();
      expect(result.data).toMatchObject({
        viewer: { id: 'guest', role: 'GUEST' },
      });
    });

    it('refuses a guest everything else, in the caller’s language', async () => {
      const result = await api.graphql('{ me { viewer { id } } }');
      expect(result.data).toBeNull();
      expect(result.errors?.[0].message).toBe('Sign in required');

      const bg = await api.graphql(
        '{ me { viewer { id } } }',
        {},
        { 'x-lang': 'bg' },
      );
      expect(bg.errors?.[0].message).toBe('Необходим е вход в системата');
    });

    it('turns the forwarded identity into a USER', async () => {
      const result = await api.graphql(
        '{ viewer { id role email } }',
        {},
        asUser('ada'),
      );
      expect(result.data).toEqual({
        viewer: { id: 'ada', role: 'USER', email: 'ada@example.com' },
      });
    });

    it('makes an ADMIN only from a verified admin email', async () => {
      const role = async (extra: Record<string, unknown>) =>
        (
          await api.graphql<{ viewer: { role: string } }>(
            '{ viewer { role } }',
            {},
            asUser('boss', extra),
          )
        ).data?.viewer.role;
      expect(await role({ email_verified: false })).toBe('USER');
      expect(await role({ email_verified: true })).toBe('ADMIN');
    });
  });

  describe('the deployed entries', () => {
    it('`api` serves every domain; a domain is a module, not a lambda', async () => {
      const api = await startApi('api');
      try {
        const sdl = (
          await api.graphql<{ _service: { sdl: string } }>(
            '{ _service { sdl } }',
          )
        ).data!._service.sdl;
        for (const field of [
          'me:',
          'todos(',
          'createTodo(',
          'markNotificationRead(',
          'adminOverview:',
          'form(',
          'runDailyJobs:',
        ]) {
          expect(sdl).toContain(field);
        }
      } finally {
        await api.stop();
      }
    });

    it('only the scheduler (SYSTEM) may run the daily jobs', async () => {
      const api = await startApi('api');
      const RUN = 'mutation { runDailyJobs { reminders } }';
      const system = { user: JSON.stringify({ system: true }) };
      const refusedWith = async (headers?: Record<string, string>) =>
        (await api.graphql(RUN, {}, headers)).errors?.[0].message;
      // a failed expectation must still stop the server (or Jest never exits)
      try {
        expect(await refusedWith()).toBe('Sign in required');
        expect(await refusedWith(asUser('ada'))).toBe('Not allowed');
        expect((await api.graphql(RUN, {}, system)).data).toEqual({
          runDailyJobs: { reminders: 0 },
        });
        // ...and SYSTEM reaches nothing else
        const todos = await api.graphql('{ todos { id } }', {}, system);
        expect(todos.errors?.[0].message).toBe('Not allowed');
      } finally {
        await api.stop();
      }
    });
  });

  describe('the local entry, standalone', () => {
    let api: ApiServer;
    beforeAll(async () => {
      api = await startApi('local', { SERVICE_KEY: 'e2e-key' });
    });
    afterAll(() => api?.stop());

    it('ignores a forged `user` header', async () => {
      const result = await api.graphql(
        '{ viewer { id role } }',
        {},
        asUser('forged'),
      );
      expect(result.data).toEqual({ viewer: { id: 'guest', role: 'GUEST' } });
      const me = await api.graphql(
        '{ me { viewer { id } } }',
        {},
        asUser('forged'),
      );
      expect(me.errors?.[0].message).toBe('Sign in required');
    });

    it('treats a token that is not a Firebase ID token as a guest', async () => {
      const result = await api.graphql(
        '{ viewer { role } }',
        {},
        { authorization: 'Bearer not-a-jwt' },
      );
      expect(result.data).toEqual({ viewer: { role: 'GUEST' } });
    });

    it('lets a browser send every header the web app sends (CORS preflight)', async () => {
      // A header missing from the API's CORS list fails the preflight, and
      // with it EVERY request of the page: the user looks signed out.
      const res = await fetch(api.url, {
        method: 'OPTIONS',
        headers: {
          origin: 'http://localhost:1234',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'authorization,content-type,x-lang',
        },
      });
      expect(res.status).toBe(200);
      const allowed = (res.headers.get('access-control-allow-headers') ?? '')
        .toLowerCase()
        .split(',');
      expect(allowed).toEqual(
        expect.arrayContaining(['authorization', 'content-type', 'x-lang']),
      );
    });

    it('accepts the scheduler only with the right service key', async () => {
      const RUN = 'mutation { runDailyJobs { reminders } }';
      const wrong = await api.graphql(RUN, {}, { 'x-service-key': 'nope' });
      expect(wrong.errors?.[0].message).toBe('Sign in required');
      const right = await api.graphql(RUN, {}, { 'x-service-key': 'e2e-key' });
      expect(right.data).toEqual({ runDailyJobs: { reminders: 0 } });
    });
  });
});

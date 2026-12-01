import { ApiServer, asUser, startApi } from './support/api-server';

/**
 * Authorization end to end. Default deny: a resolver that is not in a role's
 * permission map (src/app/auth/permissions) is refused. New resolvers that
 * need a role get a case here.
 */
describe('auth', () => {
  describe('the deployed entry, behind the gateway', () => {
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

    it('refuses a guest everything else', async () => {
      const result = await api.graphql('{ notes { id } }');
      expect(result.data).toBeNull();
      expect(result.errors?.[0].message).toBe('Sign in required');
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
      expect(await role({})).toBe('USER');
      expect(await role({ email_verified: true })).toBe('ADMIN');
    });
  });

  describe('the local entry, standalone', () => {
    let api: ApiServer;
    beforeAll(async () => {
      api = await startApi('local');
    });
    afterAll(() => api?.stop());

    it('ignores a forged `user` header', async () => {
      const result = await api.graphql(
        '{ viewer { id role } }',
        {},
        asUser('forged'),
      );
      expect(result.data).toEqual({ viewer: { id: 'guest', role: 'GUEST' } });
      const notes = await api.graphql('{ notes { id } }', {}, asUser('forged'));
      expect(notes.errors?.[0].message).toBe('Sign in required');
    });

    it('treats a token that is not a Firebase ID token as a guest', async () => {
      const result = await api.graphql(
        '{ viewer { role } }',
        {},
        { authorization: 'Bearer not-a-jwt' },
      );
      expect(result.data).toEqual({ viewer: { role: 'GUEST' } });
    });
  });
});

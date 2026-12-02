/**
 * The auth function with no network: tokens that are not JWTs are rejected
 * by jose before any key is fetched.
 */
const load = () => {
  let auth: typeof import('./index');
  // A fresh module = a fresh pod (the project id is cached per module);
  // isolateModules needs a synchronous require.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  jest.isolateModules(() => (auth = require('./index')));
  return auth!.default;
};

const ctx = (headers: Record<string, string>) => ({ request: { headers } });

describe('gateway auth function', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('no token: nothing forwarded (the API sees a GUEST)', async () => {
    expect(await load()(ctx({}))).toEqual({});
  });

  it('"Bearer undefined" is not a token', async () => {
    expect(await load()(ctx({ authorization: 'Bearer undefined' }))).toEqual({
      authorization: 'Bearer undefined',
    });
  });

  it('invalid token: no user header, authorization passed through', async () => {
    const out = await load()(ctx({ authorization: 'Bearer not-a-jwt' }));
    expect(out.user).toBeUndefined();
    expect(out.authorization).toBe('Bearer not-a-jwt');
  });

  it('never forwards a `user` header the client sent', async () => {
    const out = await load()(
      ctx({ user: JSON.stringify({ user_id: 'forged' }) }),
    );
    expect(out).toEqual({});
  });

  it('forwards the language the caller reads', async () => {
    expect(await load()(ctx({ 'x-lang': 'bg' }))).toEqual({ 'x-lang': 'bg' });
    expect(await load()(ctx({ 'accept-language': 'en-GB,en;q=0.9' }))).toEqual({
      'x-lang': 'en-GB',
    });
    // never a value that is not a language code
    expect(await load()(ctx({ 'x-lang': 'bg\r\nuser: x' }))).toEqual({});
  });

  it('passes on the mark of the MCP runtime, and only that value', async () => {
    expect(await load()(ctx({ 'x-lambforge-via': 'mcp' }))).toEqual({
      'x-lambforge-via': 'mcp',
    });
    expect(await load()(ctx({ 'x-lambforge-via': 'browser' }))).toEqual({});
  });

  it('the scheduler is SYSTEM only with the key of the secret', async () => {
    const getSecret = (async () => ({ SERVICE_KEY: 'right-key' })) as never;
    const call = (key: string) =>
      load()({ request: { headers: { 'x-service-key': key } }, getSecret });
    expect(await call('right-key')).toEqual({
      user: JSON.stringify({ system: true }),
    });
    expect(await call('wrong-key')).toEqual({});
    expect(await call('right-ke')).toEqual({});
    // no key configured: nobody is SYSTEM, whatever is sent
    const none = load()({
      request: { headers: { 'x-service-key': 'anything' } },
      getSecret: (async () => ({})) as never,
    });
    expect(await none).toEqual({});
  });

  it('reads the environment secret once per pod; a failing read falls back', async () => {
    const auth = load();
    const getSecret = jest.fn().mockRejectedValue(new Error('not mounted'));
    const call = (token: string) =>
      auth({
        request: { headers: { authorization: `Bearer ${token}` } },
        getSecret,
      });

    expect((await call('not-a-jwt')).user).toBeUndefined();
    expect((await call('still-not-a-jwt')).user).toBeUndefined();
    expect(getSecret).toHaveBeenCalledTimes(1);
    expect(getSecret).toHaveBeenCalledWith('environment');
  });
});

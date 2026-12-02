import { firstValueFrom } from 'rxjs';

import { AUTH_CONFIG } from './auth.config';
import { resolveUser, userFromGatewayHeader } from './auth-context';

describe('userFromGatewayHeader', () => {
  const admins = AUTH_CONFIG.PLATFORM_ADMIN_EMAIL;
  beforeEach(() => (AUTH_CONFIG.PLATFORM_ADMIN_EMAIL = ['boss@example.com']));
  afterEach(() => (AUTH_CONFIG.PLATFORM_ADMIN_EMAIL = admins));

  it('maps a forwarded identity to a USER', () => {
    const user = userFromGatewayHeader(
      JSON.stringify({ user_id: 'u1', email: 'ada@example.com', name: 'Ada' }),
    );
    expect(user).toMatchObject({ id: 'u1', type: 'USER', name: 'Ada' });
  });

  it('makes an admin only from a VERIFIED admin email', () => {
    const identity = { user_id: 'u2', email: 'Boss@Example.com' };
    expect(userFromGatewayHeader(JSON.stringify(identity)).type).toBe('USER');
    expect(
      userFromGatewayHeader(
        JSON.stringify({ ...identity, email_verified: true }),
      ).type,
    ).toBe('ADMIN');
  });

  it('makes SYSTEM only from the gateway-verified scheduler', () => {
    expect(userFromGatewayHeader('{"system":true}')).toMatchObject({
      id: 'system',
      type: 'SYSTEM',
    });
    expect(userFromGatewayHeader('{"system":"true"}').type).toBe('GUEST');
  });

  it('reads the caller language, English for a machine', () => {
    const user = JSON.stringify({ user_id: 'u1' });
    expect(userFromGatewayHeader(user).lang).toBe('en');
    expect(userFromGatewayHeader(user, { 'accept-language': '*' }).lang).toBe(
      'en',
    );
    expect(
      userFromGatewayHeader(user, { 'accept-language': 'bg-BG,bg' }).lang,
    ).toBe('bg');
    expect(userFromGatewayHeader(user, { 'x-lang': 'bg' }).lang).toBe('bg');
    expect(
      userFromGatewayHeader(user, { 'x-lang': 'en', 'accept-language': 'bg' })
        .lang,
    ).toBe('en');
  });

  it('treats a broken or id-less header as a GUEST', () => {
    expect(userFromGatewayHeader('not json').type).toBe('GUEST');
    expect(userFromGatewayHeader('{"email":"a@b.c"}').type).toBe('GUEST');
  });
});

describe('resolveUser', () => {
  const trust = AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER;
  afterEach(() => (AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER = trust));

  it('ignores the `user` header unless the lambda is private', async () => {
    AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER = false;
    const user = await firstValueFrom(
      resolveUser({ user: JSON.stringify({ user_id: 'forged' }) }),
    );
    expect(user.type).toBe('GUEST');
  });

  it('trusts the `user` header behind the gateway', async () => {
    AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER = true;
    const user = await firstValueFrom(
      resolveUser({ user: JSON.stringify({ user_id: 'u1' }) }),
    );
    expect(user).toMatchObject({ id: 'u1', type: 'USER' });
  });

  it('the service key makes SYSTEM only when one is configured and it matches', async () => {
    const key = AUTH_CONFIG.SERVICE_KEY;
    AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER = false;
    const type = async (sent?: string) =>
      (await firstValueFrom(resolveUser({ 'x-service-key': sent }))).type;
    AUTH_CONFIG.SERVICE_KEY = '';
    expect(await type('')).toBe('GUEST');
    AUTH_CONFIG.SERVICE_KEY = 'right';
    expect(await type('wrong')).toBe('GUEST');
    expect(await type('right')).toBe('SYSTEM');
    // a socket is never the scheduler
    expect(
      (
        await firstValueFrom(
          resolveUser({ 'x-service-key': 'right' }, { socket: true }),
        )
      ).type,
    ).toBe('GUEST');
    AUTH_CONFIG.SERVICE_KEY = key;
  });

  it('a missing or placeholder token is a GUEST, without a network call', async () => {
    AUTH_CONFIG.TRUST_GATEWAY_USER_HEADER = false;
    for (const authorization of [
      undefined,
      'Bearer undefined',
      'Bearer null',
    ]) {
      expect((await firstValueFrom(resolveUser({ authorization }))).type).toBe(
        'GUEST',
      );
    }
  });
});

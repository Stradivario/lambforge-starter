import { tenantAllowed } from './firebase-token';

describe('tenantAllowed (Lambforge Auth, plan 88)', () => {
  it('no tenant configured: only people without a tenant', () => {
    expect(tenantAllowed({ sign_in_provider: 'google.com' }, undefined)).toBe(
      true,
    );
    expect(tenantAllowed({ tenant: 'other-app-x1' }, undefined)).toBe(false);
  });

  it('a tenant configured: only that tenant', () => {
    expect(tenantAllowed({ tenant: 'my-app-a1' }, 'my-app-a1')).toBe(true);
    expect(tenantAllowed({ tenant: 'other-app-x1' }, 'my-app-a1')).toBe(false);
    expect(tenantAllowed({ sign_in_provider: 'google.com' }, 'my-app-a1')).toBe(
      false,
    );
  });
});

import { ACTIVITY_ACTIONS } from '@starter/shared';

import { ADMIN } from './admin';
import { MUTATION_AUDIT } from './audit';
import { SYSTEM } from './system';
import { USER } from './user';

const mutationsOf = (map: Record<string, unknown>) =>
  Object.entries(map)
    .filter(([, rule]) => !!(rule as { mutation?: unknown }).mutation)
    .map(([name]) => name);

describe('the audit trail covers every change', () => {
  it('every mutation a person can call records an action or says why not', () => {
    const missing = [
      ...new Set([
        ...mutationsOf(USER),
        ...mutationsOf(ADMIN),
        ...mutationsOf(SYSTEM),
      ]),
    ].filter((name) => !(name in MUTATION_AUDIT));
    expect(missing).toEqual([]);
  });

  it('every action code is one the interfaces can name', () => {
    const used = Object.values(MUTATION_AUDIT).flatMap((v) =>
      Array.isArray(v) ? v : [],
    );
    expect(used.filter((a) => !ACTIVITY_ACTIONS.includes(a))).toEqual([]);
    // and every code is used by some mutation
    expect(ACTIVITY_ACTIONS.filter((a) => !used.includes(a))).toEqual([]);
  });
});

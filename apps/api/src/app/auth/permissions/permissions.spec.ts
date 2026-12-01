import { ADMIN } from './admin';
import { GUEST } from './guest';
import { USER } from './user';

/**
 * The permission maps are the security model: this spec pins what an
 * anonymous caller can reach. Adding a resolver to GUEST must be a decision,
 * so it fails here until the list below is updated.
 */
describe('permission maps', () => {
  it('a GUEST reaches only the probes and viewer', () => {
    expect(Object.keys(GUEST).sort()).toEqual(['_service', 'status', 'viewer']);
  });

  it('each role includes the one below', () => {
    for (const field of Object.keys(GUEST)) expect(USER).toHaveProperty(field);
    for (const field of Object.keys(USER)) expect(ADMIN).toHaveProperty(field);
  });

  it('notes need a signed-in user', () => {
    for (const field of ['notes', 'createNote', 'deleteNote']) {
      expect(GUEST).not.toHaveProperty(field);
      expect(USER).toHaveProperty(field);
    }
  });
});

import { ApiServer, startApi } from './support/api-server';
import { CREATE_TODO, people, SET_DONE, uid } from './support/scenario';
import { startTokenIssuer, TokenIssuer } from './support/token-issuer';

const OVERVIEW =
  '{ adminOverview { people activeLastWeek todosOpen todosDone notificationsLastWeek notificationsPending notificationsFailed pushDevices } }';
const ANNOUNCE =
  'mutation ($input: AnnouncementInput!) { adminAnnounce(input: $input) }';

/**
 * The platform admin panel's API: everything, for a platform admin (a
 * VERIFIED e-mail in PLATFORM_ADMIN_EMAIL), nothing for anyone else. It sees
 * counts - never what a person wrote in a todo.
 */
describe('admin', () => {
  let issuer: TokenIssuer;
  let api: ApiServer;
  beforeAll(async () => {
    issuer = await startTokenIssuer();
    api = await startApi('local', {
      ...issuer.env,
      PLATFORM_ADMIN_EMAIL: 'root@example.com',
    });
  });
  afterAll(async () => {
    await api?.stop();
    await issuer?.stop();
  });

  it('sees every account, the counts, the outbox and the trail', async () => {
    const as = people(api, issuer);
    const ada = as(uid('ada'));
    await ada('{ me { viewer { id } } }');
    const { createTodo } = await ada<{ createTodo: { id: string } }>(
      CREATE_TODO,
      { input: { title: 'Secret plan' } },
    );
    await ada(SET_DONE, { id: createTodo.id, done: true });
    await ada(CREATE_TODO, { input: { title: 'Another' } });
    const root = as('root');
    await root('{ me { viewer { id } } }');

    const { adminOverview } = await root<{
      adminOverview: Record<string, number>;
    }>(OVERVIEW);
    expect(adminOverview.people).toBeGreaterThanOrEqual(2);
    expect(adminOverview.activeLastWeek).toBeGreaterThanOrEqual(2);
    expect(adminOverview.todosOpen).toBeGreaterThanOrEqual(1);
    expect(adminOverview.todosDone).toBeGreaterThanOrEqual(1);

    const { adminUsers } = await root<{
      adminUsers: { userId: string; email: string; todos: number }[];
    }>('query ($s: String) { adminUsers(search: $s) { userId email todos } }', {
      s: 'ada',
    });
    expect(adminUsers).toEqual([
      expect.objectContaining({
        email: expect.stringMatching(/^ada\d+@/),
        todos: 2,
      }),
    ]);

    const { adminActivity } = await root<{
      adminActivity: { action: string }[];
    }>('{ adminActivity(limit: 500) { action } }');
    expect(adminActivity.map((a) => a.action)).toEqual(
      expect.arrayContaining(['TODO_CREATED', 'TODO_DONE']),
    );
  });

  it('announces to one person or to everyone - through the announcement form', async () => {
    const as = people(api, issuer);
    const [anaId, bobId] = [uid('ana'), uid('bob')];
    const [ana, bob] = [as(anaId), as(bobId)];
    await ana('{ me { viewer { id } } }');
    await bob('{ me { viewer { id } } }');
    const root = as('root');

    // the form's rules, in the API: a person must be picked for ONE
    expect(
      await root.refused(ANNOUNCE, {
        input: { audience: 'ONE', title: 'Hi', body: 'x' },
      }),
    ).toBe('Choose one.');
    expect(
      await root.refused(ANNOUNCE, {
        input: { audience: 'ONE', userId: 'nobody', title: 'Hi', body: 'x' },
      }),
    ).toBe('Choose one of the options.');

    expect(
      await root(ANNOUNCE, {
        input: {
          audience: 'ONE',
          userId: anaId,
          title: 'Hi Ana',
          body: 'Welcome',
        },
      }),
    ).toEqual({ adminAnnounce: 1 });
    const inbox = (who: typeof ana) =>
      who<{
        notifications: {
          items: { type: string; subject: string; detail: string }[];
        };
      }>('{ notifications { items { type subject detail } } }');
    expect((await inbox(ana)).notifications.items).toEqual([
      { type: 'ANNOUNCEMENT', subject: 'Hi Ana', detail: 'Welcome' },
    ]);
    expect((await inbox(bob)).notifications.items).toEqual([]);

    const all = await root<{ adminAnnounce: number }>(ANNOUNCE, {
      input: { audience: 'ALL', title: 'Maintenance', body: 'Tonight' },
    });
    expect(all.adminAnnounce).toBeGreaterThanOrEqual(3);
    expect((await inbox(bob)).notifications.items[0].subject).toBe(
      'Maintenance',
    );
  });

  it('refuses everyone else - a signed-in user included', async () => {
    const someone = people(api, issuer)(uid('mallory'));
    expect(await someone.refused(OVERVIEW)).toBe('Not allowed');
    expect(
      await someone.refused(ANNOUNCE, {
        input: { audience: 'ALL', title: 'x', body: 'y' },
      }),
    ).toBe('Not allowed');
  });
});

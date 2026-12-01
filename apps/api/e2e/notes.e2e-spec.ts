import { ApiServer, asUser, startApi } from './support/api-server';

/**
 * The notes API end to end, as the deployed lambda runs: private, behind the
 * gateway, the caller arriving in the `user` header.
 */
describe('notes (as the gateway calls the API)', () => {
  let api: ApiServer;

  beforeAll(async () => {
    api = await startApi('api');
  });
  afterAll(() => api?.stop());

  const CREATE = `mutation ($input: NoteInput!) {
    createNote(input: $input) { id title body createdAt }
  }`;
  const LIST = '{ notes { id title body } }';
  const DELETE = 'mutation ($id: String!) { deleteNote(id: $id) }';

  it('creates, lists and deletes a note for its owner', async () => {
    const created = await api.graphql<{ createNote: { id: string } }>(
      CREATE,
      { input: { title: 'Quarterly VAT', body: 'due on the 14th' } },
      asUser('ada'),
    );
    expect(created.errors).toBeUndefined();
    expect(created.data?.createNote).toMatchObject({
      title: 'Quarterly VAT',
      body: 'due on the 14th',
    });
    const id = created.data!.createNote.id;

    const listed = await api.graphql(LIST, {}, asUser('ada'));
    expect(listed.data).toEqual({
      notes: [{ id, title: 'Quarterly VAT', body: 'due on the 14th' }],
    });

    const removed = await api.graphql(DELETE, { id }, asUser('ada'));
    expect(removed.data).toEqual({ deleteNote: true });
    expect((await api.graphql(LIST, {}, asUser('ada'))).data).toEqual({
      notes: [],
    });
  });

  it('keeps one user out of another user’s notes', async () => {
    const created = await api.graphql<{ createNote: { id: string } }>(
      CREATE,
      { input: { title: 'private' } },
      asUser('ada'),
    );
    const id = created.data!.createNote.id;

    expect((await api.graphql(LIST, {}, asUser('linus'))).data).toEqual({
      notes: [],
    });
    const stolen = await api.graphql(DELETE, { id }, asUser('linus'));
    expect(stolen.errors?.[0].message).toContain('was not found');
    expect(
      (await api.graphql<{ notes: unknown[] }>(LIST, {}, asUser('ada'))).data
        ?.notes,
    ).toHaveLength(1);
  });

  it('refuses an invalid note with the shared rule’s message', async () => {
    const result = await api.graphql(
      CREATE,
      { input: { title: '   ' } },
      asUser('ada'),
    );
    expect(result.errors?.[0].message).toBe('A note needs a title.');
  });
});

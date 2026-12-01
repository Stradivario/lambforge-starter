import type { PubSubService } from '@gapi/core';
import { firstValueFrom } from 'rxjs';

import { MemoryNotesRepository } from './memory-notes.repository';
import { NotesEvents } from './notes.events';
import { NotesService } from './notes.service';

/**
 * A service spec: the real service over the in-memory repository (the same
 * contract as MongoDB) - no mocking library, no DI container. Observables
 * are awaited with `firstValueFrom` only here, at the edge of the test.
 */
describe('NotesService', () => {
  let service: NotesService;
  /** What was published, as [channel, event]. */
  let published: [string, unknown][];
  let publish: (channel: string, event: unknown) => Promise<void>;

  beforeEach(() => {
    published = [];
    publish = async (channel, event) => void published.push([channel, event]);
    // The pub/sub boundary as a two-line fake - the real NotesEvents on top.
    const pubsub = {
      publish: (channel: string, event: unknown) => publish(channel, event),
    } as unknown as PubSubService;
    service = new NotesService(
      new MemoryNotesRepository(),
      new NotesEvents(pubsub),
    );
  });

  it('creates a note and lists it for its owner only', async () => {
    const note = await firstValueFrom(
      service.create('ada', { title: '  VAT return  ', body: 'due Friday' }),
    );

    expect(note).toMatchObject({ title: 'VAT return', body: 'due Friday' });
    expect(note.id).toBeTruthy();
    expect(Number.isNaN(Date.parse(note.createdAt))).toBe(false);
    expect(await firstValueFrom(service.list('ada'))).toEqual([note]);
    expect(await firstValueFrom(service.list('linus'))).toEqual([]);
  });

  it('lists the newest note first', async () => {
    await firstValueFrom(service.create('ada', { title: 'first' }));
    await firstValueFrom(service.create('ada', { title: 'second' }));

    const titles = (await firstValueFrom(service.list('ada'))).map(
      (n) => n.title,
    );
    expect(titles).toEqual(['second', 'first']);
  });

  it('refuses an invalid note with a message the user can act on', async () => {
    await expect(
      firstValueFrom(service.create('ada', { title: '   ' })),
    ).rejects.toMatchObject({
      message: 'A note needs a title.',
      output: { statusCode: 400 },
    });
    expect(await firstValueFrom(service.list('ada'))).toEqual([]);
  });

  it("never deletes another user's note", async () => {
    const note = await firstValueFrom(service.create('ada', { title: 'mine' }));

    await expect(
      firstValueFrom(service.remove('linus', note.id)),
    ).rejects.toMatchObject({ output: { statusCode: 404 } });
    expect(await firstValueFrom(service.list('ada'))).toHaveLength(1);

    expect(await firstValueFrom(service.remove('ada', note.id))).toBe(true);
    expect(await firstValueFrom(service.list('ada'))).toEqual([]);
  });

  it('publishes every change on the owner’s own channel', async () => {
    const note = await firstValueFrom(service.create('ada', { title: 'x' }));
    await firstValueFrom(service.remove('ada', note.id));

    expect(published).toEqual([
      ['notes.ada', { type: 'CREATED', noteId: note.id, note }],
      ['notes.ada', { type: 'DELETED', noteId: note.id, note: null }],
    ]);
  });

  it('publishes nothing for a refused change', async () => {
    await expect(
      firstValueFrom(service.create('ada', { title: '' })),
    ).rejects.toBeTruthy();
    await expect(
      firstValueFrom(service.remove('ada', 'nope')),
    ).rejects.toBeTruthy();
    expect(published).toEqual([]);
  });

  it('a failed publish never fails the change itself', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    publish = () => Promise.reject(new Error('broker down'));

    const note = await firstValueFrom(service.create('ada', { title: 'x' }));
    expect(await firstValueFrom(service.list('ada'))).toEqual([note]);
    jest.restoreAllMocks();
  });

  it('keeps wildcards out of the channel name', async () => {
    await firstValueFrom(service.create('a.b>*', { title: 'x' }));
    expect(published[0][0]).toBe('notes.a_b__');
  });
});

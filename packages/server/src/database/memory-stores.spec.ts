import { firstValueFrom } from 'rxjs';

import { MemoryStores } from './memory-stores';

interface Doc {
  id: string;
  userId: string;
  name: string;
  status?: string | null;
}

describe('MemoryStores', () => {
  const docs = () => new MemoryStores().collection<Doc>('todos');

  it('finds by equality and by membership', async () => {
    const c = docs();
    await firstValueFrom(c.insert({ id: '1', userId: 'u1', name: 'a' }));
    await firstValueFrom(
      c.insert({ id: '2', userId: 'u1', name: 'b', status: 'x' }),
    );
    await firstValueFrom(c.insert({ id: '3', userId: 'u2', name: 'c' }));

    expect(await firstValueFrom(c.find({ userId: 'u1' }))).toHaveLength(2);
    expect(
      await firstValueFrom(c.find({ id: { in: ['1', '3'] } })),
    ).toHaveLength(2);
    // a missing field equals null
    expect(
      await firstValueFrom(c.find({ userId: 'u1', status: null })),
    ).toHaveLength(1);
    expect(await firstValueFrom(c.findOne({ id: '9' }))).toBeNull();
  });

  it('never hands out the stored object', async () => {
    const c = docs();
    const doc = { id: '1', userId: 'u1', name: 'a' };
    await firstValueFrom(c.insert(doc));
    doc.name = 'changed outside';
    const read = await firstValueFrom(c.findOne({ id: '1' }));
    read!.name = 'changed after read';
    expect((await firstValueFrom(c.findOne({ id: '1' })))!.name).toBe('a');
  });

  it('inserts once, updates and removes', async () => {
    const c = docs();
    const doc = { id: '1', userId: 'u1', name: 'a' };
    expect(await firstValueFrom(c.insertIfAbsent(doc))).toBe(true);
    expect(
      await firstValueFrom(c.insertIfAbsent({ ...doc, name: 'again' })),
    ).toBe(false);
    expect(
      await firstValueFrom(c.update({ id: '1', userId: 'u1' }, { name: 'b' })),
    ).toMatchObject({ name: 'b' });
    // the owner in the filter keeps another user out
    expect(
      await firstValueFrom(
        c.update({ id: '1', userId: 'u2' }, { name: 'stolen' }),
      ),
    ).toBeNull();
    expect(
      await firstValueFrom(c.updateMany({ userId: 'u1' }, { status: 'x' })),
    ).toBe(1);
    expect(await firstValueFrom(c.remove({ id: '1', userId: 'u2' }))).toBe(0);
    expect(await firstValueFrom(c.remove({ id: '1', userId: 'u1' }))).toBe(1);
  });
});

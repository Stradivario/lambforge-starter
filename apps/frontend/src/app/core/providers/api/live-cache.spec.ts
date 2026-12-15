import { InMemoryCache } from '@rxdi/graphql-client';
import { parse } from 'graphql';

import { forgetChange } from './live-cache';

// Apollo ships its own copy of `graphql`: same AST, other type.
const LIST = parse(`
  query {
    things {
      id
      name
    }
    other {
      id
    }
  }
`) as never;

const filled = () => {
  const cache = new InMemoryCache();
  cache.writeQuery({
    query: LIST,
    data: {
      things: [
        { __typename: 'Thing', id: 't1', name: 'one' },
        { __typename: 'Thing', id: 't2', name: 'two' },
      ],
      other: { __typename: 'Other', id: 'o1' },
    },
  });
  return cache;
};

describe('forgetChange', () => {
  it('forgets what a changed object said - the list reads it again', () => {
    const cache = filled();
    forgetChange(cache, { kind: 'Thing', action: 'UPDATED', ids: ['t1'] }, {});
    expect(cache.extract()['Thing:t1']).toEqual({
      __typename: 'Thing',
      id: 't1',
    });
    expect(cache.extract()['Thing:t2']).toEqual({
      __typename: 'Thing',
      id: 't2',
      name: 'two',
    });
    // a hole, not a shorter list: a watching query reads it again
    expect(cache.diff({ query: LIST, optimistic: false }).complete).toBe(false);
  });

  it('drops a deleted object - the lists that held it lose it', () => {
    const cache = filled();
    forgetChange(cache, { kind: 'Thing', action: 'DELETED', ids: ['t1'] }, {});
    expect(cache.extract()['Thing:t1']).toBeUndefined();
    const { result } = cache.diff<{ things: { id: string }[] }>({
      query: LIST,
      optimistic: false,
    });
    expect(result?.things.map((t) => t.id)).toEqual(['t2']);
  });

  it('forgets the fields that show the kind (a new one in a list)', () => {
    const cache = filled();
    forgetChange(
      cache,
      { kind: 'Thing', action: 'CREATED', ids: ['t9'] },
      { Thing: ['things'] },
    );
    const root = cache.extract()['ROOT_QUERY'] as Record<string, unknown>;
    expect(root['things']).toBeUndefined();
    expect(root['other']).toBeDefined();
  });

  it('leaves everything else as it was', () => {
    const cache = filled();
    forgetChange(cache, { kind: 'Nothing', action: 'UPDATED', ids: ['x'] }, {});
    expect(Object.keys(cache.extract())).toEqual(
      Object.keys(filled().extract()),
    );
  });
});

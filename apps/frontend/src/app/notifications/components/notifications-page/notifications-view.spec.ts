import type { INotification } from '@introspection/index';

import { groupByDay, notificationsOfTab } from './notifications-view';

const n = (id: string, createdAt: string, read = false) =>
  ({ id, createdAt, read }) as INotification;

const LIST = [
  n('n4', '2026-12-01T15:00:00.000Z'),
  n('n3', '2026-12-01T09:00:00.000Z', true),
  n('n2', '2026-11-30T18:30:00.000Z'),
  n('n1', '2026-11-28T08:00:00.000Z', true),
];

describe('the inbox', () => {
  it('cuts the list into days and keeps its order', () => {
    expect(
      groupByDay(LIST).map((d) => [d.day, d.items.map((i) => i.id)]),
    ).toEqual([
      ['2026-12-01', ['n4', 'n3']],
      ['2026-11-30', ['n2']],
      ['2026-11-28', ['n1']],
    ]);
    expect(groupByDay([])).toEqual([]);
  });

  it('the unread tab shows only what was not read', () => {
    expect(notificationsOfTab(LIST, 'UNREAD').map((i) => i.id)).toEqual([
      'n4',
      'n2',
    ]);
    expect(notificationsOfTab(LIST, 'ALL')).toBe(LIST);
  });
});

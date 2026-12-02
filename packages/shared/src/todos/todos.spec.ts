import { byUrgency, daysUntil, isDue, isOverdue } from './index';

const todo = (o: Partial<Parameters<typeof isDue>[0]> = {}) => ({
  done: false,
  dueDate: null as string | null,
  priority: 'NORMAL',
  createdAt: '2026-12-01T10:00:00.000Z',
  ...o,
});

describe('todo rules', () => {
  it('counts days and knows what is due', () => {
    expect(daysUntil('2026-12-03', '2026-12-01')).toBe(2);
    expect(daysUntil('2026-11-30', '2026-12-01')).toBe(-1);
    expect(isDue(todo({ dueDate: '2026-12-02' }), '2026-12-01')).toBe(true);
    expect(isDue(todo({ dueDate: '2026-12-03' }), '2026-12-01')).toBe(false);
    expect(isDue(todo({ dueDate: '2026-12-03' }), '2026-12-01', 3)).toBe(true);
    // done, or no date: never due
    expect(
      isDue(todo({ dueDate: '2026-11-01', done: true }), '2026-12-01'),
    ).toBe(false);
    expect(isDue(todo(), '2026-12-01')).toBe(false);
    expect(isOverdue(todo({ dueDate: '2026-11-30' }), '2026-12-01')).toBe(true);
  });

  it('orders open before done, then by date, priority and age', () => {
    const list = [
      todo({ dueDate: null, priority: 'HIGH' }),
      todo({ done: true, dueDate: '2026-11-01' }),
      todo({ dueDate: '2026-12-05', priority: 'LOW' }),
      todo({ dueDate: '2026-12-05', priority: 'HIGH' }),
      todo({ dueDate: '2026-12-02' }),
    ];
    expect(
      [...list].sort(byUrgency).map((t) => [t.done, t.dueDate, t.priority]),
    ).toEqual([
      [false, '2026-12-02', 'NORMAL'],
      [false, '2026-12-05', 'HIGH'],
      [false, '2026-12-05', 'LOW'],
      [false, null, 'HIGH'],
      [true, '2026-11-01', 'NORMAL'],
    ]);
  });
});

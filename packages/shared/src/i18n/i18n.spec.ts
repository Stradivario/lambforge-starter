import { message, MESSAGES } from './messages';
import { NOTIFICATION_TYPES, notificationText } from './notifications';
import { formatDate, formatMoney, interpolate, toLang } from './translate';

describe('i18n', () => {
  it('has every message in both languages', () => {
    expect(Object.keys(MESSAGES.bg).sort()).toEqual(
      Object.keys(MESSAGES.en).sort(),
    );
    for (const text of Object.values(MESSAGES.bg)) expect(text).toBeTruthy();
  });

  it('has a title and a body for every notification type', () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(MESSAGES.en[`notification.${type}.title` as never]).toBeTruthy();
      expect(MESSAGES.en[`notification.${type}.body` as never]).toBeTruthy();
    }
  });

  it('interpolates and falls back', () => {
    expect(interpolate('{a} and {b}', { a: 'x' })).toBe('x and ');
    expect(message('en', 'error.not-found', { thing: 'The todo' })).toBe(
      'The todo was not found - it may have been removed.',
    );
    expect(toLang('bg-BG,bg;q=0.9')).toBe('bg');
    expect(toLang('EN')).toBe('en');
    // an unsupported language falls back to the default (English)
    expect(toLang('de')).toBe('en');
    expect(toLang(undefined)).toBe('en');
  });

  it('formats money and dates', () => {
    expect(formatMoney('en', 1234.5)).toBe('1,234.50 EUR');
    expect(formatMoney('bg', null)).toBe('');
    expect(formatDate('2026-12-14')).toBe('14.12.2026');
  });

  it('renders a notification from its facts', () => {
    const text = notificationText('en', {
      type: 'TODOS_DUE',
      count: 2,
      subject: 'Renew the domain',
      dueDate: '2026-12-14',
    });
    expect(text.title).toBe('2 todos are due');
    expect(text.body).toBe(
      '2 of your todos are due soon or overdue. The nearest: Renew the domain, due 14.12.2026.',
    );
    expect(
      notificationText('bg', {
        type: 'ANNOUNCEMENT',
        subject: 'Maintenance',
        detail: 'Tonight 22:00-23:00.',
      }),
    ).toEqual({ title: 'Maintenance', body: 'Tonight 22:00-23:00.' });
    expect(notificationText('en', { type: 'NEW_KIND', subject: 'x' })).toEqual({
      title: 'x',
      body: '',
    });
  });
});

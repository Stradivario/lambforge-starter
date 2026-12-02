import { ACTIVITY_ACTIONS } from '@starter/shared';

import { admin } from './dict/admin';
import { common } from './dict/common';
import { notifications } from './dict/notifications';
import { profile } from './dict/profile';
import { todos } from './dict/todos';
import { initialLang, label, translate } from './i18n';

const ALL = { common, todos, notifications, profile, admin };

describe('i18n', () => {
  it('names every audit action in both languages', () => {
    const keys = Object.values(ALL).flatMap((d) => Object.keys(d.bg));
    for (const action of ACTIVITY_ACTIONS) {
      expect(keys).toContain(`activity.${action}`);
    }
  });

  it.each(Object.entries(ALL))(
    '%s: Bulgarian and English have the same keys, none empty',
    (_name, dict) => {
      expect(Object.keys(dict.bg).sort()).toEqual(Object.keys(dict.en).sort());
      for (const text of [
        ...Object.values(dict.en),
        ...Object.values(dict.bg),
      ]) {
        expect(String(text).trim()).not.toBe('');
      }
    },
  );

  it('no key is defined by two features', () => {
    const keys = Object.values(ALL).flatMap((d) => Object.keys(d.en));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('translates, interpolates and labels API values', () => {
    const bg = translate('bg');
    expect(bg('nav.todos')).toBe('Задачи');
    expect(bg('common.days-left', { count: 3 })).toBe('остават 3 дни');
    expect(label(translate('en'), 'todos.priority', 'HIGH')).toBe('High');
    expect(label(bg, 'todos.priority', null)).toBe('');
    // the same function every time: a view model that holds it stays equal
    expect(translate('bg')).toBe(bg);
  });

  it('starts with the stored language, then the configured, then the browser', () => {
    expect(initialLang('en', 'bg-BG', '')).toBe('en');
    expect(initialLang(null, 'bg-BG', 'en')).toBe('en');
    expect(initialLang(null, 'en-GB', '')).toBe('en');
    expect(initialLang(null, 'bg-BG', '')).toBe('bg');
    // not one of ours: the default (English)
    expect(initialLang(null, 'de-DE', '')).toBe('en');
    expect(initialLang('xx', '', '')).toBe('en');
  });
});

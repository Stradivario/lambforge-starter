import type { IMe, INotification } from '@introspection/index';

import {
  checkVerification,
  markAllNotificationsRead,
  markNotificationRead,
  meLoaded,
  notificationReceived,
  notificationsLoaded,
  setLang,
  toggleMenu,
} from './app-actions';
import { appReducer } from './app-reducer';
import { AppState, initialAppState, userContext } from './app-state';

const me = (role = 'USER', emailVerified = true): IMe => ({
  viewer: { id: 'ada', role, emailVerified, name: 'Ada', email: 'ada@x.io' },
  firstSeenAt: null,
});

const notification = (id: string, read = false): INotification =>
  ({
    id,
    read,
    type: 'TODOS_DUE',
    link: '/',
    createdAt: '',
  }) as INotification;

describe('appReducer', () => {
  const start = initialAppState('bg', 'ledger');
  const reduce = (state: AppState, ...actions: { type: string }[]) =>
    actions.reduce((s, a) => appReducer(start)(s, a as never), state);

  it('knows who is signed in - a guest is nobody', () => {
    expect(userContext(reduce(start, meLoaded(me())))).toEqual({
      userId: 'ada',
      name: 'Ada',
      email: 'ada@x.io',
      emailVerified: true,
      isAdmin: false,
    });
    expect(userContext(reduce(start, meLoaded(me('ADMIN'))))?.isAdmin).toBe(
      true,
    );
    expect(userContext(reduce(start, meLoaded(me('GUEST'))))).toBeNull();
    expect(userContext(start)).toBeNull();
  });

  it('a checked verification says whether the e-mail is verified now', () => {
    const checking = reduce(start, checkVerification());
    expect(checking.verification).toBe('checking');
    expect(reduce(checking, meLoaded(me('USER', false))).verification).toBe(
      'unverified',
    );
    expect(reduce(checking, meLoaded(me())).verification).toBe('');
  });

  it('one menu at a time; the same one toggles shut', () => {
    const open = reduce(start, toggleMenu('bell'));
    expect(open.menu).toBe('bell');
    expect(reduce(open, toggleMenu('user')).menu).toBe('user');
    expect(reduce(open, toggleMenu('bell')).menu).toBe('');
  });

  it('returns the same state for a preference that did not change', () => {
    expect(reduce(start, setLang('bg'))).toBe(start);
    expect(reduce(start, setLang('en')).lang).toBe('en');
  });

  describe('the inbox', () => {
    const loaded = reduce(
      start,
      notificationsLoaded({
        unread: 1,
        items: [notification('n1'), notification('n0', true)],
      }),
    );

    it('adds a live notification once and counts it', () => {
      const next = reduce(loaded, notificationReceived(notification('n2')));
      expect(next.notifications?.map((n) => n.id)).toEqual(['n2', 'n1', 'n0']);
      expect(next.unread).toBe(2);
      // the same event again (a reconnect) changes nothing
      expect(reduce(next, notificationReceived(notification('n2')))).toBe(next);
    });

    it('marks one, then all, as read', () => {
      const one = reduce(loaded, markNotificationRead('n1'));
      expect(one.unread).toBe(0);
      expect(reduce(one, markNotificationRead('n1'))).toBe(one);
      expect(reduce(one, markAllNotificationsRead())).toBe(one);
      const all = reduce(loaded, markAllNotificationsRead());
      expect(all.notifications?.every((n) => n.read)).toBe(true);
    });
  });
});

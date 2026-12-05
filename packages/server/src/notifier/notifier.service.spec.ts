import { PubSubService } from '@gapi/core';
import type { PushPayload } from '@starter/shared';
import { firstValueFrom, Observable, of } from 'rxjs';

import { ENVIRONMENT } from '../base';
import { MemoryStores } from '../database';
import { deviceId, NotificationDispatcher, Notifier } from './notifier.service';
import type {
  Mail,
  Mailer,
  NotificationEventRecord,
  NotificationRecord,
  PreferencesRecord,
  Pusher,
  PushResult,
  PushSubscriptionRecord,
  PushTarget,
  Recipient,
} from './notifier.tokens';

/**
 * The pipeline over the in-memory stores: the outbox, the claim, the
 * channels per preference, a device the browser dropped. The mailer and the
 * push service are recording fakes; nothing else is mocked.
 */
class FakeMailer implements Mailer {
  sent: Mail[] = [];
  send(mail: Mail): Observable<void> {
    this.sent.push(mail);
    return of(undefined);
  }
}

class FakePusher implements Pusher {
  readonly publicKey = 'test-public-key';
  sent: { target: PushTarget; payload: PushPayload }[] = [];
  answer: PushResult = 'sent';
  send(target: PushTarget, payload: PushPayload): Observable<PushResult> {
    this.sent.push({ target, payload });
    return of(this.answer);
  }
}

// one process: it delivers its own events at once (as apps/api locally)
ENVIRONMENT.NOTIFICATION_DELIVERY = 'here';

describe('the notification pipeline', () => {
  const person = (
    userId: string | null,
    email = `${userId}@example.com`,
  ): Recipient => ({ userId, email, name: userId ?? 'someone' });

  let stores: MemoryStores;
  let mailer: FakeMailer;
  let pusher: FakePusher;
  let published: { channel: string; data: unknown }[];
  let dispatcher: NotificationDispatcher;
  let notifier: Notifier;

  const all = <T extends { id: string }>(name: string) =>
    firstValueFrom(stores.collection<T>(name as never).find({}));

  beforeEach(() => {
    stores = new MemoryStores();
    mailer = new FakeMailer();
    pusher = new FakePusher();
    published = [];
    const pubsub = {
      publish: (channel: string, data: unknown) => {
        published.push({ channel, data });
        return Promise.resolve();
      },
    } as unknown as PubSubService;
    dispatcher = new NotificationDispatcher(stores, mailer, pusher, pubsub);
    notifier = new Notifier(stores, pubsub, dispatcher);
  });

  const addDevice = (userId: string, endpoint: string) =>
    firstValueFrom(
      stores.collection<PushSubscriptionRecord>('push_subscriptions').insert({
        id: deviceId(endpoint),
        userId,
        endpoint,
        p256dh: 'p',
        auth: 'a',
        label: 'Chrome on Linux',
        createdAt: '2026-01-01T00:00:00.000Z',
        lastSentAt: null,
        lastError: null,
      }),
    );

  it('one notice: an outbox event, the bell, the live event, e-mail and push', async () => {
    await addDevice('ana', 'https://push.example/ana');
    await firstValueFrom(
      notifier.send({
        to: [person('ana'), person('olga')],
        exceptUserId: 'olga',
        facts: {
          type: 'TODOS_DUE',
          count: 2,
          subject: 'Renew the domain',
          dueDate: '2026-12-01',
        },
        link: '/',
        email: true,
      }),
    );
    const [event] = await all<NotificationEventRecord>('notification_events');
    expect(event).toMatchObject({
      status: 'DONE',
      attempts: 1,
      recipients: [{ userId: 'ana', email: 'ana@example.com' }],
      result: { inbox: 1, email: 1, push: 1 },
    });
    const inbox = await all<NotificationRecord>('notifications');
    expect(inbox.map((n) => [n.userId, n.type])).toEqual([
      ['ana', 'TODOS_DUE'],
    ]);
    expect(published.map((p) => p.channel)).toEqual(['notifications.ana']);
    expect(mailer.sent.map((m) => m.to)).toEqual(['ana@example.com']);
    expect(pusher.sent[0].payload).toMatchObject({
      link: '/',
      category: 'TODOS',
    });
    expect(pusher.sent[0].payload.body).toContain('Renew the domain');
  });

  it('follows the person: e-mail and push switched off for a category, the bell stays', async () => {
    await addDevice('ana', 'https://push.example/ana');
    await firstValueFrom(
      stores.collection<PreferencesRecord>('notification_preferences').insert({
        id: 'ana',
        preferences: [{ category: 'TODOS', email: false, push: false }],
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    );
    const notice = {
      to: [person('ana')],
      link: '/x',
      email: true,
    };
    await firstValueFrom(
      notifier.send({
        ...notice,
        facts: { type: 'TODOS_DUE', subject: 'off' },
      }),
    );
    await firstValueFrom(
      notifier.send({
        ...notice,
        facts: { type: 'ANNOUNCEMENT', subject: 'on' },
      }),
    );
    expect((await all<NotificationRecord>('notifications')).length).toBe(2);
    expect(mailer.sent.map((m) => m.subject)).toEqual([
      expect.stringContaining('on'),
    ]);
    expect(pusher.sent.length).toBe(1);
  });

  it('someone without an account gets the e-mail only; a dropped device is removed', async () => {
    await addDevice('ana', 'https://push.example/gone');
    pusher.answer = 'gone';
    await firstValueFrom(
      notifier.send({
        to: [person(null, 'new@example.com'), person('ana')],
        facts: {
          type: 'ANNOUNCEMENT',
          actor: 'Olga',
          subject: 'Welcome aboard',
        },
        link: '/welcome',
        email: true,
      }),
    );
    expect(mailer.sent.map((m) => m.to).sort()).toEqual([
      'ana@example.com',
      'new@example.com',
    ]);
    expect(
      (await all<NotificationRecord>('notifications')).map((n) => n.userId),
    ).toEqual(['ana']);
    expect(await all('push_subscriptions')).toEqual([]);
  });

  it('an event is delivered once, however often it is handled', async () => {
    await firstValueFrom(
      stores.collection<NotificationEventRecord>('notification_events').insert({
        id: 'e1',
        language: 'en',
        recipients: [{ userId: 'ana', email: null, name: null }],
        facts: { type: 'TODOS_DUE', count: 2 },
        link: '/',
        email: false,
        status: 'PENDING',
        attempts: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        deliveredAt: null,
        result: null,
      }),
    );
    const [first, second] = await Promise.all([
      firstValueFrom(dispatcher.handle('e1')),
      firstValueFrom(dispatcher.handle('e1')),
    ]);
    expect([first, second].filter(Boolean)).toEqual([true]);
    expect((await all<NotificationRecord>('notifications')).length).toBe(1);
    // a sweep finds nothing left
    expect(await firstValueFrom(dispatcher.sweep())).toBe(0);
  });

  it('the sweep delivers what was left in the outbox', async () => {
    await firstValueFrom(
      stores.collection<NotificationEventRecord>('notification_events').insert({
        id: 'left',
        language: 'en',
        recipients: [{ userId: 'ana', email: null, name: null }],
        facts: { type: 'TODOS_DUE', count: 1 },
        link: '/',
        email: false,
        status: 'PENDING',
        attempts: 0,
        createdAt: '2020-01-01T00:00:00.000Z',
        deliveredAt: null,
        result: null,
      }),
    );
    expect(await firstValueFrom(dispatcher.sweep())).toBe(1);
    expect((await all<NotificationRecord>('notifications')).length).toBe(1);
  });
});

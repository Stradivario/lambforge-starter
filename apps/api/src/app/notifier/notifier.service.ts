import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, PubSubService } from '@gapi/core';
import {
  allows,
  categoryOf,
  Lang,
  message,
  NOTIFICATION_EVENTS_SUBJECT,
  NotificationFacts,
  notificationText,
  PushPayload,
  toLang,
} from '@starter/shared';
import { defer, forkJoin, from, Observable, of } from 'rxjs';
import { catchError, concatMap, map, switchMap, toArray } from 'rxjs/operators';

import { ENVIRONMENT, now, serves } from '@app/app.constants';
import { Stores } from '@database';

import {
  Mailer,
  NotificationEventRecord,
  NotificationRecord,
  notificationsChannel,
  PreferencesRecord,
  Pusher,
  PushSubscriptionRecord,
  Recipient,
} from './notifier.tokens';

export interface Notice {
  /** Who to tell: accounts (and/or e-mail addresses). The actor is skipped. */
  to: Recipient[];
  /** The language of the e-mail and the push (the inbox renders each
   * reader's own). Default `en`. */
  language?: string;
  /** What happened - stored as facts, rendered in the reader's language. */
  facts: NotificationFacts;
  /** The page it opens, e.g. `/` or `/notifications`. */
  link: string;
  /** Also send an e-mail (things a person must act on). */
  email?: boolean;
  /** The user who caused it: never notified about their own action. */
  exceptUserId?: string;
}

/**
 * Who delivers: a process that serves the `notifications` domain (the `api`
 * lambda; locally the one process) - never the WebSocket-only lambda. It
 * delivers its own notices at once, and listens on
 * NOTIFICATION_EVENTS_SUBJECT for the nudges of lambdas that do not serve
 * the domain (a split-off domain). Without NATS: the process that sent it.
 */
const delivers = () =>
  serves('notifications') && !ENVIRONMENT.SUBSCRIPTIONS_ONLY;
const deliversHere = () => delivers() || ENVIRONMENT.PUBSUB !== 'nats';

/** The id of a device: one row per browser, whoever signs in on it. */
export const deviceId = (endpoint: string) =>
  createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

/**
 * Delivers the outbox. An event is CLAIMED first (PENDING -> SENDING, only
 * if nobody else did), so several replicas - or a nudge and a sweep - never
 * deliver it twice. Per recipient and their preferences: the bell (always),
 * e-mail, push.
 */
@Injectable()
export class NotificationDispatcher {
  constructor(
    @Inject(Stores) private stores: Stores,
    @Inject(Mailer) private mailer: Mailer,
    @Inject(Pusher) private pusher: Pusher,
    private pubsub: PubSubService,
  ) {}

  private get events() {
    return this.stores.collection<NotificationEventRecord>(
      'notification_events',
    );
  }
  private get inboxes() {
    return this.stores.collection<NotificationRecord>('notifications');
  }
  private get preferences() {
    return this.stores.collection<PreferencesRecord>(
      'notification_preferences',
    );
  }
  private get devices() {
    return this.stores.collection<PushSubscriptionRecord>('push_subscriptions');
  }

  /** The VAPID public key browsers subscribe with ('' = push is off). */
  get publicKey() {
    return this.pusher.publicKey;
  }

  /**
   * A delivering process: listen for nudges from every other lambda, and
   * deliver what was left over (a restart between write and delivery).
   */
  start(): void {
    if (!delivers() || ENVIRONMENT.PUBSUB !== 'nats') return;
    const sub = this.pubsub.sub as unknown as {
      subscribe(
        subject: string,
        handler: (m: { id?: string }) => void,
      ): unknown;
    };
    Promise.resolve(
      sub.subscribe(NOTIFICATION_EVENTS_SUBJECT, (m) => {
        if (m?.id) this.handle(m.id).subscribe();
      }),
    ).catch((e: Error) =>
      console.error('[notifier] can not listen for events:', e.message),
    );
    this.sweep().subscribe();
  }

  /** Deliver what is still PENDING (or FAILED, up to 3 attempts). */
  sweep(): Observable<number> {
    const before = new Date(Date.now() - 30_000).toISOString();
    return forkJoin([
      this.events.find({ status: 'PENDING' }),
      this.events.find({ status: 'FAILED' }),
    ]).pipe(
      map(([pending, failed]) =>
        [...pending.filter((e) => e.createdAt < before), ...failed].filter(
          (e) => e.attempts < 3,
        ),
      ),
      switchMap((due) =>
        from(due).pipe(
          concatMap((e) => this.handle(e.id)),
          toArray(),
          map((done) => done.filter(Boolean).length),
        ),
      ),
      catchError((e: Error) => {
        console.error('[notifier] sweep failed:', e.message);
        return of(0);
      }),
    );
  }

  /** Claim one event and deliver it; true when this call delivered it. */
  handle(id: string): Observable<boolean> {
    return this.events.findOne({ id }).pipe(
      switchMap((event) => {
        if (!event || event.status === 'DONE' || event.status === 'SENDING') {
          return of(null);
        }
        return this.events.update(
          { id, status: event.status, attempts: event.attempts },
          { status: 'SENDING', attempts: event.attempts + 1 },
        );
      }),
      switchMap((claimed) => {
        if (!claimed) return of(false);
        return forkJoin(
          claimed.recipients.map((r) => this.deliver(claimed, r)),
        ).pipe(
          map((results) =>
            results.reduce(
              (sum, r) => ({
                inbox: sum.inbox + r.inbox,
                email: sum.email + r.email,
                push: sum.push + r.push,
              }),
              { inbox: 0, email: 0, push: 0 },
            ),
          ),
          switchMap((result) =>
            this.events.update(
              { id },
              { status: 'DONE', deliveredAt: now(), result },
            ),
          ),
          map(() => true),
          catchError((e: Error) => {
            console.error(`[notifier] event ${id} failed:`, e.message);
            return this.events
              .update(
                { id },
                {
                  status: 'FAILED',
                  result: { inbox: 0, email: 0, push: 0, error: e.message },
                },
              )
              .pipe(map(() => false));
          }),
        );
      }),
    );
  }

  private deliver(
    event: NotificationEventRecord,
    to: Recipient,
  ): Observable<{ inbox: number; email: number; push: number }> {
    const prefs = to.userId
      ? this.preferences.findOne({ id: to.userId })
      : of(null);
    return prefs.pipe(
      switchMap((saved) => {
        const chosen = saved?.preferences;
        return forkJoin([
          to.userId ? this.inbox(event, to.userId) : of(0),
          event.email && to.email && allows(chosen, event.facts.type, 'EMAIL')
            ? this.mail(event, to.email)
            : of(0),
          to.userId && allows(chosen, event.facts.type, 'PUSH')
            ? this.push(event, to.userId)
            : of(0),
        ]);
      }),
      map(([inbox, email, push]) => ({ inbox, email, push })),
    );
  }

  /** The inbox row + the live event on the person's own channel. */
  private inbox(
    event: NotificationEventRecord,
    userId: string,
  ): Observable<number> {
    const { facts } = event;
    const record: NotificationRecord = {
      id: randomUUID(),
      userId,
      type: facts.type,
      actor: facts.actor ?? null,
      subject: facts.subject ?? null,
      detail: facts.detail ?? null,
      amount: facts.amount ?? null,
      dueDate: facts.dueDate ?? null,
      count: facts.count ?? null,
      link: event.link,
      read: false,
      createdAt: now(),
    };
    return this.inboxes.insert(record).pipe(
      // `userId` stays on the server: the event is the GraphQL type
      switchMap(({ userId: _owner, ...live }) =>
        defer(() =>
          Promise.resolve(
            this.pubsub.publish(notificationsChannel(userId), live),
          ),
        ),
      ),
      map(() => 1),
      catchError((e: Error) => {
        console.error('[notifier] notification not delivered:', e.message);
        return of(0);
      }),
    );
  }

  private text(event: NotificationEventRecord) {
    const lang: Lang = toLang(event.language);
    return { lang, ...notificationText(lang, event.facts) };
  }

  private mail(event: NotificationEventRecord, to: string): Observable<number> {
    const { lang, title, body } = this.text(event);
    const url = `${ENVIRONMENT.APP_URL}${event.link}`;
    const footer = message(lang, 'mail.footer', {
      app: ENVIRONMENT.APP_NAME,
      url,
    });
    return this.mailer
      .send({
        to,
        subject: `${title} - ${ENVIRONMENT.APP_NAME}`,
        text: `${body}\n\n${footer}\n`,
      })
      .pipe(
        map(() => 1),
        catchError((e: Error) => {
          console.error(`[notifier] mail to ${to} failed:`, e.message);
          return of(0);
        }),
      );
  }

  /** Every device the person allowed; a device the browser dropped is removed. */
  private push(
    event: NotificationEventRecord,
    userId: string,
  ): Observable<number> {
    if (!this.pusher.publicKey) return of(0);
    const { title, body } = this.text(event);
    const payload: PushPayload = {
      title,
      body,
      link: event.link,
      tag: `${event.facts.type}-${event.id}`,
      category: categoryOf(event.facts.type),
    };
    return this.devices.find({ userId }).pipe(
      switchMap((devices) =>
        devices.length
          ? forkJoin(
              devices.map((device) =>
                this.pusher
                  .send(device, payload)
                  .pipe(
                    switchMap((result) =>
                      result === 'gone'
                        ? this.devices
                            .remove({ id: device.id, userId })
                            .pipe(map(() => 0))
                        : this.devices
                            .update(
                              { id: device.id, userId },
                              result === 'sent'
                                ? { lastSentAt: now(), lastError: null }
                                : { lastError: result },
                            )
                            .pipe(map(() => (result === 'sent' ? 1 : 0))),
                    ),
                  ),
              ),
            ).pipe(map((sent) => sent.reduce((a, b) => a + b, 0)))
          : of(0),
      ),
      catchError((e: Error) => {
        console.error('[notifier] push failed:', e.message);
        return of(0);
      }),
    );
  }
}

/**
 * Tells people what happened - the ONE seam every domain uses
 * (@starter/shared `notify` has the whole picture). A notice becomes an
 * event in the outbox (`notification_events`) and a nudge on the central
 * subject; the dispatcher delivers it. The change that caused it is already
 * saved: nothing here may fail it.
 */
@Injectable()
export class Notifier {
  constructor(
    @Inject(Stores) private stores: Stores,
    private pubsub: PubSubService,
    private dispatcher: NotificationDispatcher,
  ) {}

  send(notice: Notice): Observable<void> {
    const recipients: Recipient[] = notice.to
      .filter((m) => !notice.exceptUserId || m.userId !== notice.exceptUserId)
      .map((m) => ({
        userId: m.userId ?? null,
        email: m.email || null,
        name: m.name || null,
      }));
    if (!recipients.length) return of(undefined);
    const event: NotificationEventRecord = {
      id: randomUUID(),
      language: toLang(notice.language ?? 'en'),
      recipients,
      facts: notice.facts,
      link: notice.link,
      email: !!notice.email,
      status: 'PENDING',
      attempts: 0,
      createdAt: now(),
      deliveredAt: null,
      result: null,
    };
    return this.stores
      .collection<NotificationEventRecord>('notification_events')
      .insert(event)
      .pipe(
        switchMap(() =>
          deliversHere()
            ? this.dispatcher.handle(event.id)
            : defer(() =>
                Promise.resolve(
                  this.pubsub.publish(NOTIFICATION_EVENTS_SUBJECT, {
                    id: event.id,
                  }),
                ),
              ),
        ),
        map(() => undefined),
        catchError((e: Error) => {
          console.error('[notifier] event not queued:', e.message);
          return of(undefined);
        }),
      );
  }
}

import { Boom, Inject, Injectable } from '@gapi/core';
import type { IUserType } from '@starter/server';
import { notFound, refusal } from '@starter/server';
import { ActivityRecord, AuditLog } from '@starter/server';
import { Stores } from '@starter/server';
import {
  NotificationDispatcher,
  NotificationEventRecord,
  Notifier,
  PushSubscriptionRecord,
} from '@starter/server';
import type {
  IAdminActivity,
  IAdminNotificationEvent,
  IAdminOverview,
  IAdminUser,
  IAnnouncementInput,
} from '@starter/shared';
import { ANNOUNCEMENT_FORM, FormValues, validateForm } from '@starter/shared';
import { forkJoin, Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

/** What the admin views read of other domains (by collection, not import). */
interface UserRow {
  id: string;
  email: string | null;
  name: string | null;
  language: string;
  firstSeenAt: string;
  lastSeenAt: string;
}
interface TodoRow {
  id: string;
  userId: string;
  done: boolean;
}

const WEEK = 7 * 24 * 3600 * 1000;
const matches = (
  search: string | null | undefined,
  ...values: (string | null | undefined)[]
) =>
  !search ||
  values.some((v) =>
    (v ?? '').toLowerCase().includes(search.trim().toLowerCase()),
  );

/**
 * The platform admin's view of everything - every account, todo count,
 * notification and audit entry. READ-ONLY except redelivering a failed
 * notification and sending an announcement. Only an ADMIN (a verified
 * e-mail in PLATFORM_ADMIN_EMAIL): the permission map says so, and every
 * method checks again. It never reads what a person wrote (todo titles):
 * counts only.
 */
@Injectable()
export class AdminService {
  constructor(
    @Inject(Stores) private stores: Stores,
    private dispatcher: NotificationDispatcher,
    private notifier: Notifier,
    private audit: AuditLog,
  ) {}

  private all<T extends { id: string }>(
    name: Parameters<Stores['collection']>[0],
  ) {
    return this.stores.collection<T>(name).find({});
  }

  private admin(user: IUserType): void {
    if (user.type !== 'ADMIN') {
      throw refusal(user.lang, 'error.admin-only', undefined, 'forbidden');
    }
  }

  overview(user: IUserType): Observable<IAdminOverview> {
    this.admin(user);
    const since = new Date(Date.now() - WEEK).toISOString();
    return forkJoin([
      this.all<UserRow>('users'),
      this.all<TodoRow>('todos'),
      this.all<NotificationEventRecord>('notification_events'),
      this.all<PushSubscriptionRecord>('push_subscriptions'),
    ]).pipe(
      map(([users, todos, events, devices]) => ({
        people: users.length,
        activeLastWeek: users.filter((u) => u.lastSeenAt >= since).length,
        todosOpen: todos.filter((t) => !t.done).length,
        todosDone: todos.filter((t) => t.done).length,
        notificationsLastWeek: events.filter((e) => e.createdAt >= since)
          .length,
        notificationsPending: events.filter((e) => e.status === 'PENDING')
          .length,
        notificationsFailed: events.filter((e) => e.status === 'FAILED').length,
        pushDevices: devices.length,
      })),
    );
  }

  users(user: IUserType, search?: string | null): Observable<IAdminUser[]> {
    this.admin(user);
    return forkJoin([
      this.all<UserRow>('users'),
      this.all<TodoRow>('todos'),
      this.all<PushSubscriptionRecord>('push_subscriptions'),
    ]).pipe(
      map(([users, todos, devices]) =>
        users
          .filter((u) => matches(search, u.email, u.name, u.id))
          .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
          .map((u) => ({
            userId: u.id,
            email: u.email,
            name: u.name,
            firstSeenAt: u.firstSeenAt,
            lastSeenAt: u.lastSeenAt,
            todos: todos.filter((t) => t.userId === u.id).length,
            pushDevices: devices.filter((d) => d.userId === u.id).length,
          })),
      ),
    );
  }

  notificationEvents(
    user: IUserType,
    status?: string | null,
  ): Observable<IAdminNotificationEvent[]> {
    this.admin(user);
    return this.all<NotificationEventRecord>('notification_events').pipe(
      map((events) =>
        events
          .filter((e) => !status || e.status === status)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 200)
          .map((e) => ({
            id: e.id,
            type: e.facts.type,
            recipients: e.recipients.length,
            status: e.status,
            attempts: e.attempts,
            createdAt: e.createdAt,
            deliveredAt: e.deliveredAt,
            inbox: e.result?.inbox ?? 0,
            email: e.result?.email ?? 0,
            push: e.result?.push ?? 0,
            error: e.result?.error ?? null,
          })),
      ),
    );
  }

  activity(
    user: IUserType,
    limit?: number | null,
  ): Observable<IAdminActivity[]> {
    this.admin(user);
    return this.all<ActivityRecord>('activity').pipe(
      map((activity) =>
        activity
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, Math.min(Math.max(limit ?? 100, 1), 500)),
      ),
    );
  }

  /** A FAILED (or stuck) event: try again, from the first recipient. */
  redeliver(user: IUserType, id: string): Observable<IAdminNotificationEvent> {
    this.admin(user);
    const events = this.stores.collection<NotificationEventRecord>(
      'notification_events',
    );
    return events.findOne({ id }).pipe(
      switchMap((event) => {
        if (!event) throw notFound(user.lang, 'thing.notification-event');
        if (event.status === 'DONE') return of(true);
        return events
          .update({ id }, { status: 'PENDING', attempts: 0 })
          .pipe(switchMap(() => this.dispatcher.handle(id)));
      }),
      switchMap(() => this.notificationEvents(user)),
      map((all) => all.find((e) => e.id === id)!),
    );
  }

  /**
   * A message to everyone, or to one account - checked with the
   * `announcement` form (the users it may go to are the recorded accounts).
   * The bell + push (and e-mail when the person allows it). Audited.
   */
  announce(user: IUserType, input: IAnnouncementInput): Observable<number> {
    this.admin(user);
    return this.all<UserRow>('users').pipe(
      switchMap((users) => {
        const problems = validateForm(
          ANNOUNCEMENT_FORM,
          input as unknown as FormValues,
          user.lang,
          { users: users.map((u) => u.id) },
        );
        const first = Object.values(problems).find(Boolean);
        if (first) throw Boom.badRequest(first);
        // the actor is never told about their own action
        const to = (
          input.audience === 'ONE'
            ? users.filter((u) => u.id === input.userId)
            : users.filter((u) => u.id !== user.id)
        ).map((u) => ({ userId: u.id, email: u.email, name: u.name }));
        return this.notifier
          .send({
            to,
            language: user.lang,
            facts: {
              type: 'ANNOUNCEMENT',
              actor: user.name || user.email || 'Admin',
              subject: input.title.trim(),
              detail: input.body.trim(),
            },
            link: '/notifications',
            email: true,
          })
          .pipe(
            switchMap(() =>
              this.audit.record(user, {
                action: 'ANNOUNCEMENT_SENT',
                subject: input.title.trim(),
                detail: `${to.length} recipient(s)`,
              }),
            ),
            map(() => to.length),
          );
      }),
    );
  }
}

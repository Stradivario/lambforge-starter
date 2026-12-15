import { Inject, Injectable } from '@gapi/core';
import type { IUserType } from '@starter/server';
import { LiveChanges, now } from '@starter/server';
import { refusal } from '@starter/server';
import { Stores } from '@starter/server';
import {
  deviceId,
  NotificationDispatcher,
  Notifier,
  PreferencesRecord,
  PushSubscriptionRecord,
} from '@starter/server';
import {
  deviceLabel,
  INotificationPreferenceInput,
  INotificationSettings,
  IPushDevice,
  IPushSubscriptionInput,
  withDefaults,
} from '@starter/shared';
import { forkJoin, Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

const device = ({
  id,
  label,
  createdAt,
  lastSentAt,
  lastError,
}: PushSubscriptionRecord): IPushDevice => ({
  id,
  label,
  createdAt,
  lastSentAt,
  lastError,
});

/**
 * A person's own notification settings: which categories reach them by
 * e-mail and push, and the devices that allowed push. Everything is scoped
 * by the verified caller's id.
 */
@Injectable()
export class NotificationSettingsService {
  constructor(
    @Inject(Stores) private stores: Stores,
    private dispatcher: NotificationDispatcher,
    private notifier: Notifier,
    private changes: LiveChanges,
  ) {}

  /**
   * The settings changed (a preference, a device added or removed): every
   * device of the person reads them again (`NotificationSettings`, by the
   * person's id - the settings have no id of their own).
   */
  private changed<T>(user: IUserType) {
    return switchMap((saved: T) =>
      this.changes
        .tell([user.id], {
          kind: 'NotificationSettings',
          action: 'UPDATED',
          ids: [user.id],
        })
        .pipe(map(() => saved)),
    );
  }

  private get preferences() {
    return this.stores.collection<PreferencesRecord>(
      'notification_preferences',
    );
  }
  private get devices() {
    return this.stores.collection<PushSubscriptionRecord>('push_subscriptions');
  }

  get(user: IUserType): Observable<INotificationSettings> {
    return forkJoin([
      this.preferences.findOne({ id: user.id }),
      this.devices.find({ userId: user.id }),
    ]).pipe(
      map(([saved, devices]) => ({
        pushPublicKey: this.dispatcher.publicKey,
        preferences: withDefaults(saved?.preferences),
        devices: devices
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(device),
      })),
    );
  }

  savePreferences(
    user: IUserType,
    input: INotificationPreferenceInput[],
  ): Observable<INotificationSettings> {
    const preferences = withDefaults(input);
    return this.preferences.findOne({ id: user.id }).pipe(
      switchMap((existing) =>
        existing
          ? this.preferences.update(
              { id: user.id },
              { preferences, updatedAt: now() },
            )
          : this.preferences.insert({
              id: user.id,
              preferences,
              updatedAt: now(),
            }),
      ),
      switchMap(() => this.get(user)),
      this.changed(user),
    );
  }

  /** This browser allows push: one row per device, the latest account owns it. */
  saveDevice(
    user: IUserType,
    input: IPushSubscriptionInput,
    userAgent?: string | null,
  ): Observable<IPushDevice> {
    if (!/^https:\/\//.test(input.endpoint) || !input.p256dh || !input.auth) {
      return throwInvalid(user);
    }
    const id = deviceId(input.endpoint);
    const row: PushSubscriptionRecord = {
      id,
      userId: user.id,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      label: deviceLabel(userAgent),
      createdAt: now(),
      lastSentAt: null,
      lastError: null,
    };
    // the device may have belonged to another account signed in before
    return this.devices.find({ id }).pipe(
      switchMap((rows) =>
        rows.length
          ? forkJoin(
              rows.map((r) => this.devices.remove({ id, userId: r.userId })),
            )
          : of([]),
      ),
      switchMap(() => this.devices.insert(row)),
      map(device),
      this.changed(user),
    );
  }

  /** "Turn off on this device" (by its endpoint) or "Remove" in the list (by id). */
  removeDevice(
    user: IUserType,
    ref: { id?: string | null; endpoint?: string | null },
  ): Observable<boolean> {
    const id = ref.id || (ref.endpoint ? deviceId(ref.endpoint) : '');
    if (!id) return of(false);
    return this.devices.remove({ id, userId: user.id }).pipe(
      map((removed) => removed > 0),
      this.changed(user),
    );
  }

  /** The whole pipeline, to oneself: the bell, and push to every device. */
  sendTest(user: IUserType): Observable<boolean> {
    return this.notifier
      .send({
        language: user.lang,
        to: [{ userId: user.id, email: null, name: user.name ?? null }],
        facts: { type: 'TEST' },
        link: '/profile',
      })
      .pipe(map(() => true));
  }
}

const throwInvalid = (user: IUserType) =>
  new Observable<never>((s) =>
    s.error(refusal(user.lang, 'error.push.subscription')),
  );

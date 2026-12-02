import { InjectionToken } from '@gapi/core';
import type {
  INotification,
  NotificationFacts,
  NotificationPreference,
  PushPayload,
} from '@starter/shared';
import type { Observable } from 'rxjs';

/** A notification as stored: the generated type + whose inbox it is in. */
export type NotificationRecord = Omit<INotification, '__typename'> & {
  userId: string;
};

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** Sends an e-mail. Resend when a key is configured, the log otherwise. */
export interface Mailer {
  send(mail: Mail): Observable<void>;
}

export const Mailer = new InjectionToken<Mailer>('mailer');

/**
 * The channel of ONE user's notifications. A channel per audience: the
 * broker routes an event only to the pods holding that user's sockets.
 * NATS subjects: `.` separates tokens and `*` / `>` are wildcards - an id is
 * reduced to plain characters so it can never widen the subscription.
 */
export const notificationsChannel = (userId: string) =>
  `notifications.${userId.replace(/[^A-Za-z0-9_-]/g, '_')}`;

// --- push ---

/** One device that allowed notifications (a browser's PushSubscription). */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushResult = 'sent' | 'gone' | 'failed' | 'off';

/** Sends a web push. VAPID when keys are configured, nothing otherwise. */
export interface Pusher {
  /** The VAPID public key a browser subscribes with ('' = push is off). */
  readonly publicKey: string;
  send(target: PushTarget, payload: PushPayload): Observable<PushResult>;
}

export const Pusher = new InjectionToken<Pusher>('pusher');

/** A device of a person, as stored (`push_subscriptions`). */
export interface PushSubscriptionRecord extends PushTarget {
  /** = a hash of the endpoint: one row per device, re-saving takes it over. */
  id: string;
  userId: string;
  label: string;
  createdAt: string;
  lastSentAt: string | null;
  lastError: string | null;
}

/** A person's switches (`notification_preferences`, id = the user id). */
export interface PreferencesRecord {
  id: string;
  preferences: NotificationPreference[];
  updatedAt: string;
}

// --- the outbox ---

/**
 * Who an event is for: an account (`userId` - the bell, push), and/or an
 * e-mail address (someone without an account yet gets the e-mail only).
 */
export interface Recipient {
  userId: string | null;
  email: string | null;
  name: string | null;
}

/**
 * One notice, as it waits to be delivered (`notification_events`). Written
 * by `Notifier.send` in whatever lambda caused it, claimed and delivered by
 * the dispatcher - the record of what was sent to whom, too.
 */
export interface NotificationEventRecord {
  id: string;
  /** The language the e-mail and the push are written in (`en` / `bg`). */
  language: string;
  recipients: Recipient[];
  facts: NotificationFacts;
  link: string;
  email: boolean;
  status: 'PENDING' | 'SENDING' | 'DONE' | 'FAILED';
  attempts: number;
  createdAt: string;
  deliveredAt: string | null;
  /** What happened: bell / e-mail / push counts, or the error. */
  result: { inbox: number; email: number; push: number; error?: string } | null;
}

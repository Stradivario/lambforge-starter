export const isDevelopment = () => process.env.NODE_ENV !== 'production';

export type Persistence = 'memory' | 'mongo';
export type PubSub = 'nats' | 'memory';

/**
 * Who delivers the notification outbox (the notifier layer):
 *   nudge    - an app that only WRITES events and nudges over NATS (default)
 *   listener - lambda `notifications`: listens for the nudges, delivers
 *   here     - one local process (apps/api) delivers its own events at once
 * Without NATS every process delivers its own (`here`). Set by each app's
 * src/mode.ts, never in the secret.
 */
export type NotificationDelivery = 'nudge' | 'listener' | 'here';

/**
 * Everything the app reads from the environment, in one place. Deployed, the
 * values come from the `environment` secret (lambforge.yaml `envSecrets`
 * copies it into process.env before this file loads); locally from `.env`.
 */
export const ENVIRONMENT = {
  GRAPHQL_API_ENDPOINT: process.env.GRAPHQL_API_ENDPOINT ?? '/graphql',
  GRAPHQL_API_PORT: Number(process.env.GRAPHQL_API_PORT) || 9000,
  /** Set by each app's src/mode.ts (see NotificationDelivery). */
  NOTIFICATION_DELIVERY: (process.env.NOTIFICATION_DELIVERY ??
    'nudge') as NotificationDelivery,
  /** Lambda `subscriptions` (apps/subscriptions/src/mode.ts): sockets only. */
  SUBSCRIPTIONS_ONLY: process.env.SUBSCRIPTIONS_ONLY === 'true',
  /**
   * Where data lives. `memory` keeps it in the process (development, specs,
   * e2e - nothing to run); `mongo` is required in production.
   */
  PERSISTENCE: (process.env.PERSISTENCE ??
    (isDevelopment() ? 'memory' : 'mongo')) as Persistence,
  MONGO_URI: process.env.MONGO_URI ?? 'mongodb://localhost:27017/starter',
  /**
   * How published events reach subscribers. `nats` (the default, everywhere):
   * every replica and every lambda share events. `memory`: this process only
   * - specs and e2e.
   */
  PUBSUB: (process.env.PUBSUB ?? 'nats') as PubSub,
  NATS_SERVER_URI: process.env.NATS_SERVER_URI ?? 'nats://localhost:4222',
  NATS_SERVER_NAME: process.env.NATS_SERVER_NAME ?? 'starter-api',
  NATS_SERVER_LOGGING: process.env.NATS_SERVER_LOGGING === 'true',
  /**
   * The subjects the scheduler asks the daily jobs on (request / reply):
   * `<JOBS_SUBJECT>.daily` (apps/todos). The scheduler's default is the
   * same (apps/scheduler). Tests give every API its own, so parallel suites
   * on one NATS never answer each other's requests.
   */
  JOBS_SUBJECT: process.env.JOBS_SUBJECT ?? 'starter.jobs',
  // No NATS within this time at startup -> the app does not start (pod fails).
  NATS_STARTUP_TIMEOUT_MS: Number(process.env.NATS_STARTUP_TIMEOUT_MS ?? 30000),
  /** What a link in an e-mail opens. */
  APP_URL: (process.env.APP_URL ?? 'http://localhost:1234').replace(/\/$/, ''),
  APP_NAME: process.env.APP_NAME ?? 'Lambforge starter',
  /**
   * E-mail: with a Resend API key notifications are also sent by e-mail;
   * without one they are only logged (development, e2e).
   */
  RESEND_API_KEY: process.env.RESEND_API_KEY ?? '',
  /** A sender on a domain verified in YOUR Resend account. */
  MAIL_FROM:
    process.env.MAIL_FROM ?? 'Lambforge starter <no-reply@example.com>',
  /**
   * Web push (VAPID). Generate ONCE (`npx web-push generate-vapid-keys`) into
   * the `environment` secret - changing them later drops every device that
   * already allowed notifications. Empty = push is off (the page says so).
   */
  WEB_PUSH_VAPID_PUBLIC_KEY: process.env.WEB_PUSH_VAPID_PUBLIC_KEY ?? '',
  WEB_PUSH_VAPID_PRIVATE_KEY: process.env.WEB_PUSH_VAPID_PRIVATE_KEY ?? '',
  WEB_PUSH_SUBJECT:
    process.env.WEB_PUSH_SUBJECT ?? 'mailto:no-reply@example.com',
  /** Open todos due within this many days (or overdue) are reminded. */
  REMINDER_DAYS: Number(process.env.REMINDER_DAYS ?? 1),
  /** `YYYY-MM-DD`: freezes "today" (the e2e suite; never set in production). */
  FIXED_TODAY: process.env.FIXED_TODAY ?? '',
};

/** Today as `YYYY-MM-DD` (UTC). The only clock the services read. */
export const today = (): string =>
  ENVIRONMENT.FIXED_TODAY || new Date().toISOString().slice(0, 10);

/** Now as an ISO string; on a frozen day, noon of it. */
export const now = (): string =>
  ENVIRONMENT.FIXED_TODAY
    ? `${ENVIRONMENT.FIXED_TODAY}T12:00:00.000Z`
    : new Date().toISOString();

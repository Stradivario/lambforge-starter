import { Module, ModuleWithServices } from '@gapi/core';

import { LogMailer, ResendMailer } from './mailers';
import { NotificationDispatcher, Notifier } from './notifier.service';
import { Mailer, Pusher } from './notifier.tokens';
import { NoPusher, WebPusher } from './pushers';

export interface NotifierConfig {
  /** Empty = e-mails are only logged. */
  resendApiKey: string;
  from: string;
  /** VAPID keys for web push; empty = push is off. */
  vapid: { publicKey: string; privateKey: string; subject: string };
}

/**
 * Notifications out: the outbox, the dispatcher, the inbox, the live event,
 * the e-mail, the push. An external
 * connection (the mail provider) is configured here, like every other one.
 */
@Module()
export class NotifierModule {
  static forRoot({
    resendApiKey,
    from,
    vapid,
  }: NotifierConfig): ModuleWithServices {
    return {
      module: NotifierModule,
      providers: [
        {
          provide: Mailer,
          useFactory: () =>
            resendApiKey
              ? new ResendMailer(resendApiKey, from)
              : new LogMailer(),
        },
        {
          provide: Pusher,
          useFactory: () =>
            vapid.publicKey && vapid.privateKey
              ? new WebPusher(vapid.publicKey, vapid.privateKey, vapid.subject)
              : new NoPusher(),
        },
        NotificationDispatcher,
        Notifier,
      ],
    };
  }
}

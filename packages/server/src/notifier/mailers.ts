import { defer, Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';

import type { Mail, Mailer } from './notifier.tokens';

/** Development, specs, e2e: the e-mail is only written to the log. */
export class LogMailer implements Mailer {
  send(mail: Mail): Observable<void> {
    console.log(
      `[mail] (not sent, no RESEND_API_KEY) to ${mail.to}: ${mail.subject}`,
    );
    return of(undefined);
  }
}

/** Resend's HTTP API (https://resend.com/docs/api-reference/emails). */
export class ResendMailer implements Mailer {
  constructor(
    private apiKey: string,
    private from: string,
  ) {}

  send(mail: Mail): Observable<void> {
    return defer(() =>
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
        }),
      }),
    ).pipe(
      map((response) => {
        if (!response.ok) {
          throw new Error(`Resend answered ${response.status}`);
        }
      }),
    );
  }
}

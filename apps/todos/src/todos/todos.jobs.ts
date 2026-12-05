import { Inject, Injectable } from '@gapi/core';
import { ENVIRONMENT, today } from '@starter/server';
import { Stores } from '@starter/server';
import { NotificationDispatcher, Notifier } from '@starter/server';
import { byUrgency, isDue } from '@starter/shared';
import { forkJoin, Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import type { TodoRecord } from './todos.records';

/** What the job reads of an account (by collection: domains never import each other). */
interface UserRow {
  id: string;
  email: string | null;
  name: string | null;
  language: string;
}

/** What a run of the daily jobs did - the scheduler's answer. */
export interface JobReport {
  date: string;
  reminders: number;
  redelivered: number;
}

/**
 * The daily jobs, asked by the scheduler lambda over NATS
 * (`<JOBS_SUBJECT>.daily`, todos.jobs.responder.ts).
 * Idempotent: a person is reminded once a day (`remindedOn`), so running it
 * twice changes nothing. A new recurring job goes here (skill `cron-function`).
 */
@Injectable()
export class TodoJobs {
  constructor(
    @Inject(Stores) private stores: Stores,
    private notifier: Notifier,
    private dispatcher: NotificationDispatcher,
  ) {}

  runDaily(): Observable<JobReport> {
    const date = today();
    const todos = this.stores.collection<TodoRecord>('todos');
    return todos.find({ done: false, remind: true }).pipe(
      map((open) =>
        open.filter(
          (t) =>
            isDue(t, date, ENVIRONMENT.REMINDER_DAYS) && t.remindedOn !== date,
        ),
      ),
      switchMap((due) => {
        const byUser = new Map<string, TodoRecord[]>();
        for (const t of due)
          byUser.set(t.userId, [...(byUser.get(t.userId) ?? []), t]);
        const people = [...byUser.entries()];
        if (!people.length) return of(0);
        return forkJoin(
          people.map(([userId, mine]) =>
            this.remind(userId, mine.sort(byUrgency)).pipe(
              switchMap(() =>
                todos.updateMany(
                  { userId, id: { in: mine.map((t) => t.id) } },
                  { remindedOn: date },
                ),
              ),
            ),
          ),
        ).pipe(map(() => people.length));
      }),
      // and whatever the outbox still holds (a lambda restarted mid-delivery)
      switchMap((reminders) =>
        this.dispatcher
          .sweep()
          .pipe(map((redelivered) => ({ date, reminders, redelivered }))),
      ),
    );
  }

  private remind(userId: string, due: TodoRecord[]): Observable<void> {
    return this.stores
      .collection<UserRow>('users')
      .findOne({ id: userId })
      .pipe(
        switchMap((user) =>
          this.notifier.send({
            to: [
              { userId, email: user?.email ?? null, name: user?.name ?? null },
            ],
            language: user?.language,
            facts: {
              type: 'TODOS_DUE',
              count: due.length,
              subject: due[0].title,
              dueDate: due[0].dueDate,
            },
            link: '/',
            // something to act on: also by e-mail (if the person allows it)
            email: true,
          }),
        ),
      );
  }
}

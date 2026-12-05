import { randomUUID } from 'node:crypto';
import { Boom, Inject, Injectable, PubSubService } from '@gapi/core';
import type { IUserType } from '@starter/server';
import { now, today, todosChannel } from '@starter/server';
import { notFound } from '@starter/server';
import { AuditLog } from '@starter/server';
import { Stores } from '@starter/server';
import {
  byUrgency,
  FormValues,
  initialValues,
  isOverdue,
  ITodo,
  ITodoInput,
  ITodoUpdateInput,
  TODO_FORM,
  validateForm,
} from '@starter/shared';
import { defer, Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import type { TodoRecord } from './todos.records';

/** The todo as it is sent: without the owner and the reminder marker. */
export const sentTodo = ({
  userId: _owner,
  remindedOn: _reminded,
  ...todo
}: TodoRecord): ITodo => ({ ...todo, overdue: isOverdue(todo, today()) });

const clean = (value?: string | null) => value?.trim() || null;

/**
 * The example domain: a person's own todos. Every query carries the owner
 * (`userId: user.id`) - a todo of someone else answers "not found". Every
 * change is audited and published to the person's other devices.
 *
 * Replace it with your own domain (skill `add-feature`); keep the shape:
 * check the input with the shared form, scope by owner, audit, publish.
 */
@Injectable()
export class TodosService {
  constructor(
    @Inject(Stores) private stores: Stores,
    private audit: AuditLog,
    private pubsub: PubSubService,
  ) {}

  private get todos() {
    return this.stores.collection<TodoRecord>('todos');
  }

  list(user: IUserType, openOnly = false): Observable<ITodo[]> {
    return this.todos
      .find({ userId: user.id, ...(openOnly ? { done: false } : {}) })
      .pipe(map((rows) => rows.sort(byUrgency).map(sentTodo)));
  }

  get(user: IUserType, id: string): Observable<ITodo> {
    return this.own(user, id).pipe(map(sentTodo));
  }

  /** The caller's own todo, or "not found" - never another person's. */
  private own(user: IUserType, id: string): Observable<TodoRecord> {
    return this.todos.findOne({ id, userId: user.id }).pipe(
      map((todo) => {
        if (!todo) throw notFound(user.lang, 'thing.todo');
        return todo;
      }),
    );
  }

  /** The form's own rules: the page showed exactly these messages. */
  private check(user: IUserType, values: FormValues): Observable<void> {
    const problems = validateForm(TODO_FORM, values, user.lang);
    const first = Object.values(problems).find(Boolean);
    return first ? throwError(() => Boom.badRequest(first)) : of(undefined);
  }

  create(user: IUserType, input: ITodoInput): Observable<ITodo> {
    // what was left out takes the form's starting value (priority NORMAL)
    const given = Object.fromEntries(
      Object.entries(input).filter(([, v]) => v !== undefined && v !== null),
    );
    const values = { ...initialValues(TODO_FORM), ...given } as FormValues;
    return this.check(user, values).pipe(
      switchMap(() => {
        const at = now();
        return this.todos.insert({
          id: randomUUID(),
          userId: user.id,
          title: input.title.trim(),
          notes: clean(input.notes),
          priority: String(values.priority),
          dueDate: clean(input.dueDate),
          remind: input.remind ?? values.remind !== false,
          done: false,
          doneAt: null,
          createdAt: at,
          updatedAt: at,
          remindedOn: null,
        });
      }),
      this.audit.after(user, (t) => ({
        action: 'TODO_CREATED',
        subject: t.title,
      })),
      switchMap((todo) => this.publish(user, todo)),
    );
  }

  update(
    user: IUserType,
    id: string,
    input: ITodoUpdateInput,
  ): Observable<ITodo> {
    return this.own(user, id).pipe(
      switchMap((todo) => {
        const set: Partial<TodoRecord> = {
          ...('title' in input && input.title != null
            ? { title: input.title.trim() }
            : {}),
          ...('notes' in input ? { notes: clean(input.notes) } : {}),
          ...('priority' in input && input.priority
            ? { priority: input.priority }
            : {}),
          ...('dueDate' in input
            ? { dueDate: clean(input.dueDate), remindedOn: null }
            : {}),
          ...('remind' in input && input.remind != null
            ? { remind: input.remind }
            : {}),
        };
        // the whole todo as it would be, through the same form
        return this.check(user, {
          ...todo,
          ...set,
        } as unknown as FormValues).pipe(
          switchMap(() =>
            this.todos.update(
              { id, userId: user.id },
              { ...set, updatedAt: now() },
            ),
          ),
          this.audit.after(user, {
            action: 'TODO_UPDATED',
            subject: set.title ?? todo.title,
            detail: Object.keys(set)
              .filter((k) => k !== 'remindedOn')
              .join(', '),
          }),
        );
      }),
      switchMap((saved) => this.publish(user, saved as TodoRecord)),
    );
  }

  setDone(user: IUserType, id: string, done: boolean): Observable<ITodo> {
    return this.own(user, id).pipe(
      switchMap((todo) =>
        todo.done === done
          ? of(todo)
          : this.todos
              .update(
                { id, userId: user.id },
                { done, doneAt: done ? now() : null, updatedAt: now() },
              )
              .pipe(
                this.audit.after(user, {
                  action: done ? 'TODO_DONE' : 'TODO_REOPENED',
                  subject: todo.title,
                }),
              ),
      ),
      switchMap((saved) => this.publish(user, saved as TodoRecord)),
    );
  }

  remove(user: IUserType, id: string): Observable<boolean> {
    return this.own(user, id).pipe(
      switchMap((todo) =>
        this.todos.remove({ id, userId: user.id }).pipe(
          this.audit.after(user, {
            action: 'TODO_DELETED',
            subject: todo.title,
          }),
          switchMap(() => this.publish(user, todo, true)),
        ),
      ),
      map(() => true),
    );
  }

  /**
   * Tell the person's other devices (the `todoChanged` subscription). The
   * change is already saved: a failed publish is logged, never an error.
   */
  private publish(
    user: IUserType,
    todo: TodoRecord,
    deleted = false,
  ): Observable<ITodo> {
    const sent = sentTodo(todo);
    return defer(() =>
      Promise.resolve(
        this.pubsub.publish(todosChannel(user.id), { todo: sent, deleted }),
      ),
    ).pipe(
      map(() => sent),
      catchError((e: Error) => {
        console.error('[todos] change not published:', e.message);
        return of(sent);
      }),
    );
  }
}

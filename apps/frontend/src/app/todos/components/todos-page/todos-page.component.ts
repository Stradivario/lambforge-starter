import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement } from '@rxdi/lit-html';
import { daysUntil, formatDate, Lang } from '@starter/shared';
import { map } from 'rxjs/operators';

import { AppStore, UserContext } from '@core/app';
import { label, Translate, translate } from '@core/i18n';
import type { ITodo } from '@introspection/index';
import { FieldChange } from '@shared/components/dynamic-form';
import { icon } from '@shared/icons';
import { theme } from '@shared/styles';

import {
  closeForm,
  deleteTodo,
  enterTodos,
  openForm,
  saveTodo,
  setDraft,
  setTab,
  TodosAction,
  toggleDone,
} from '../../store/todos-actions';
import { TODO_TABS, todosOfTab, TodosState } from '../../store/todos-state';
import { TodosStore } from '../../store/todos-store';

type Deps = [TodosStore, AppStore];
type Model = TodosState & {
  lang: Lang;
  context: UserContext | null;
  today: string;
};

/** "3 d left" / "Due today" / "2 d late" - from the due date and today. */
const deadline = (t: Translate, due: string, today: string) => {
  const days = daysUntil(due, today);
  return days === 0
    ? html`<span class="badge warn" data-testid="todos-deadline"
        >${t('common.due-today')}</span
      >`
    : days < 0
      ? html`<span class="badge bad" data-testid="todos-deadline"
          >${t('common.days-late', { count: -days })}</span
        >`
      : html`<span class="badge" data-testid="todos-deadline"
          >${t('common.days-left', { count: days })}</span
        >`;
};

/**
 * Route "/": the person's todos - the EXAMPLE feature. Copy its shape for
 * your first page (skill `frontend-screen`): `State` selects the view model
 * (and says "the page opened"), `Render` draws it, every event is a Reader
 * that dispatches an action; the store's effects talk to the API.
 */
@Component<Model, Deps, TodosPageComponent>({
  Settings: {
    selector: 'todos-page',
    styles: [
      theme,
      css`
        .list {
          display: grid;
          gap: 10px;
        }
        .todo {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }
        .todo.done .title {
          text-decoration: line-through;
          color: var(--text-muted);
        }
        .todo .text {
          flex: 1;
          min-width: 0;
          display: grid;
          gap: 4px;
        }
        .todo .meta {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          align-items: center;
        }
        .tick {
          width: 22px;
          height: 22px;
          margin-top: 2px;
          border-radius: 6px;
          border: 2px solid var(--border-hover);
          background: var(--surface-base);
          display: grid;
          place-items: center;
          cursor: pointer;
          flex: none;
          color: var(--text-on-primary);
        }
        .todo.done .tick {
          background: var(--primary);
          border-color: var(--primary);
        }
        .notes {
          margin: 0;
          white-space: pre-wrap;
          color: var(--text-muted);
        }
        .error {
          color: var(--danger);
        }
        .tabs {
          margin-bottom: 16px;
        }
        .tab .count {
          margin-left: 4px;
          font-family: var(--font-mono);
          font-size: 11.5px;
          color: var(--text-muted);
        }
      `,
    ],
  },
  Providers: DefineDependencies(TodosStore, AppStore)(Container),
  State(this: TodosPageComponent, [store, app]) {
    store.dispatch(enterTodos());
    // "today" is read once, at the edge: a reducer never asks for the time
    const today = new Date().toISOString().slice(0, 10);
    return app
      .withContext(store.select((s) => s))
      .pipe(map((model) => ({ ...model, today })));
  },
  Render: ([store]) =>
    function (this: TodosPageComponent, s: Model) {
      const t = translate(s.lang);
      const act = (action: TodosAction) => () => this.act(action)([store]);
      const all = s.todos ?? [];
      const shown = todosOfTab(all, s.tab);
      const counts = {
        open: all.filter((x) => !x.done).length,
        done: all.filter((x) => x.done).length,
        all: all.length,
      };

      // The form is the API's (form "todo"): <dynamic-form> renders it, the
      // store keeps the values and the problems.
      const form = () =>
        html`<section class="card" data-testid="todos-form">
          <h2>${s.editing === 'new' ? t('todos.new') : t('todos.edit')}</h2>
          ${
            s.form
              ? html`<dynamic-form
                  prefix="todo-form"
                  .form=${s.form}
                  .values=${s.draft}
                  .errors=${s.problems}
                  ?disabled=${s.saving}
                  @field-change=${(e: FieldChange) =>
                    this.act(setDraft({ [e.detail.name]: e.detail.value }))([
                      store,
                    ])}
                  @form-submit=${act(saveTodo())}
                >
                  <div slot="actions" class="toolbar">
                    <button
                      class="btn primary"
                      type="button"
                      ?disabled=${s.saving}
                      data-testid="todos-save"
                      @click=${act(saveTodo())}
                    >
                      ${icon('check', 16)}
                      ${s.saving ? t('common.saving') : t('common.save')}
                    </button>
                    <button
                      class="btn ghost"
                      type="button"
                      data-testid="todos-form-cancel"
                      @click=${act(closeForm())}
                    >
                      ${t('common.cancel')}
                    </button>
                  </div>
                </dynamic-form>`
              : html`<p class="empty">${t('common.loading')}</p>`
          }
        </section>`;

      const row = (todo: ITodo) => {
        const busy = s.busy.includes(todo.id);
        const armed = s.armed === todo.id;
        return html`<article
          class="card todo ${todo.done ? 'done' : ''}"
          data-testid="todos-item"
        >
          <button
            class="tick"
            role="checkbox"
            aria-checked=${todo.done}
            aria-label=${todo.done ? t('todos.reopen') : t('todos.done')}
            ?disabled=${busy}
            data-testid="todos-toggle"
            @click=${act(toggleDone(todo))}
          >
            ${todo.done ? icon('check', 14) : ''}
          </button>
          <div class="text">
            <strong class="title" data-testid="todos-title"
              >${todo.title}</strong
            >
            ${todo.notes ? html`<p class="notes">${todo.notes}</p>` : ''}
            <div class="meta">
              ${
                todo.priority !== 'NORMAL'
                  ? html`<span
                      class="badge ${todo.priority === 'HIGH' ? 'warn' : ''}"
                      data-testid="todos-priority"
                      >${label(t, 'todos.priority', todo.priority)}</span
                    >`
                  : ''
              }
              ${
                todo.dueDate
                  ? html`<span class="muted small num"
                        >${icon('clock', 14)} ${formatDate(todo.dueDate)}</span
                      >
                      ${todo.done ? '' : deadline(t, todo.dueDate, s.today)}`
                  : html`<span class="muted small">${t('todos.no-due')}</span>`
              }
              ${
                todo.remind && todo.dueDate && !todo.done
                  ? html`<span class="muted small" title=${t('todos.reminds')}
                      >${icon('bell', 14)}</span
                    >`
                  : ''
              }
            </div>
          </div>
          <button
            class="btn small ghost"
            data-testid="todos-edit"
            @click=${act(openForm(todo.id))}
          >
            ${icon('edit', 15)} ${t('todos.edit')}
          </button>
          <button
            class="btn small ${armed ? 'danger' : 'ghost'}"
            ?disabled=${busy}
            data-testid="todos-delete"
            @click=${act(deleteTodo(todo.id))}
          >
            ${icon('trash', 15)}
            ${armed ? t('todos.delete.confirm') : t('todos.delete')}
          </button>
        </article>`;
      };

      return html`<app-shell protected>
        <div class="page-head">
          <span class="eyebrow">${s.context?.name ?? ''}</span>
          <h1 data-testid="todos-heading">${t('todos.title')}</h1>
          ${
            s.editing
              ? ''
              : html`<button
                  class="btn primary"
                  data-testid="todos-new"
                  @click=${act(openForm('new'))}
                >
                  ${icon('plus', 16)} ${t('todos.new')}
                </button>`
          }
          <p class="lead">${t('todos.lead')}</p>
        </div>
        ${s.editing ? form() : ''}
        ${
          s.error
            ? html`<p class="error" role="alert" data-testid="todos-error">
                ${s.error}
              </p>`
            : ''
        }
        <div class="tabs" role="tablist">
          ${TODO_TABS.map(
            (tab) =>
              html`<button
                class="tab ${s.tab === tab ? 'active' : ''}"
                role="tab"
                aria-selected=${s.tab === tab}
                data-testid="todos-tab-${tab}"
                @click=${act(setTab(tab))}
              >
                ${t(`todos.tab.${tab}`)}<span class="count"
                  >${s.todos ? counts[tab] : ''}</span
                >
              </button>`,
          )}
        </div>
        ${
          s.todos === null
            ? html`<p class="empty" data-testid="todos-loading">
                ${t('common.loading')}
              </p>`
            : !shown.length
              ? html`<p class="empty" data-testid="todos-empty">
                  ${t(`todos.empty.${s.tab}`)}
                </p>`
              : html`<div class="list">${shown.map(row)}</div>`
        }
      </app-shell>`;
    },
})
export class TodosPageComponent extends LitElement {
  act(action: TodosAction): Reader<[TodosStore], void> {
    return ([store]) => store.dispatch(action);
  }
}

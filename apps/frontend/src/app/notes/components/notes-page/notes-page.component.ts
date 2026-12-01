import { Component, DefineDependencies } from '@rhtml/component';
import { Reader } from '@rhtml/di';
import { Container } from '@rxdi/core';
import { css, html, LitElement } from '@rxdi/lit-html';

import { theme } from '@shared/styles';

import {
  arm,
  createNote,
  deleteNote,
  enterNotes,
  setDraft,
} from '../../store/notes-actions';
import type { NotesState } from '../../store/notes-state';
import { NotesStore } from '../../store/notes-store';

type Deps = [NotesStore];

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

/**
 * Route "/notes": the signed-in user's notes - a form and a list.
 *
 * The pattern of every screen: `State` selects a view model from the store
 * (and says "the page opened"), `Render` draws it, and every event is a
 * Reader that dispatches an action. The component holds no state and makes no
 * request itself.
 */
@Component<NotesState, Deps, NotesPageComponent>({
  Settings: {
    selector: 'notes-page',
    styles: [
      theme,
      css`
        h1 {
          margin: 0 0 16px;
          font-size: 24px;
        }
        form {
          display: grid;
          gap: 12px;
          margin-bottom: 20px;
        }
        textarea {
          min-height: 90px;
          resize: vertical;
        }
        .actions {
          display: flex;
          justify-content: flex-end;
        }
        ul {
          list-style: none;
          margin: 0;
          padding: 0;
          display: grid;
          gap: 12px;
        }
        li {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 4px 12px;
          align-items: start;
        }
        li h2 {
          margin: 0;
          font-size: 17px;
          overflow-wrap: anywhere;
        }
        li p {
          margin: 0;
          grid-column: 1;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        li small {
          grid-column: 1;
        }
        li .btn {
          grid-column: 2;
          grid-row: 1;
        }
        .error {
          margin-bottom: 16px;
        }
      `,
    ],
  },
  Providers: DefineDependencies(NotesStore)(Container),
  State(this: NotesPageComponent, [store]) {
    store.dispatch(enterNotes());
    return store.select((s) => s);
  },
  Render: ([store]) =>
    function (this: NotesPageComponent, s: NotesState) {
      return html`<app-shell protected>
        <h1>Notes</h1>
        ${
          s.error
            ? html`<p class="error" role="alert" data-testid="notes-error">
                ${s.error}
              </p>`
            : ''
        }
        <form
          class="card"
          data-testid="note-form"
          @submit=${(e: Event) => this.save(e)([store])}
        >
          <label class="field"
            >Title
            <input
              name="title"
              maxlength="200"
              data-testid="note-title"
              .value=${s.draft.title}
              @input=${(e: Event) => this.type('title', e)([store])}
          /></label>
          <label class="field"
            >Text
            <textarea
              name="body"
              data-testid="note-body"
              .value=${s.draft.body}
              @input=${(e: Event) => this.type('body', e)([store])}
            ></textarea>
          </label>
          <div class="actions">
            <button
              class="btn primary"
              type="submit"
              data-testid="note-save"
              ?disabled=${s.saving}
            >
              ${s.saving ? 'Saving…' : 'Add note'}
            </button>
          </div>
        </form>
        ${
          s.notes === null
            ? html`<p class="muted" data-testid="notes-loading">Loading…</p>`
            : !s.notes.length
              ? html`<p class="muted" data-testid="notes-empty">
                  No notes yet. Write the first one above.
                </p>`
              : html`<ul data-testid="notes-list">
                  ${s.notes.map(
                    (n) =>
                      html`<li class="card" data-testid="note">
                        <h2>${n.title}</h2>
                        <button
                          class="btn small danger ${
                            s.armed === n.id ? 'armed' : ''
                          }"
                          data-testid="note-delete"
                          ?disabled=${s.deleting.includes(n.id)}
                          @click=${() => this.removeNote(n.id, s.armed)([store])}
                        >
                          ${s.armed === n.id ? 'Confirm' : 'Delete'}
                        </button>
                        ${n.body ? html`<p>${n.body}</p>` : ''}
                        <small class="muted">${when(n.createdAt)}</small>
                      </li>`,
                  )}
                </ul>`
        }
      </app-shell>`;
    },
})
export class NotesPageComponent extends LitElement {
  type(field: 'title' | 'body', e: Event): Reader<Deps, void> {
    return ([store]) =>
      store.dispatch(
        setDraft({
          [field]: (e.target as HTMLInputElement | HTMLTextAreaElement).value,
        }),
      );
  }

  save(e: Event): Reader<Deps, void> {
    return ([store]) => {
      e.preventDefault();
      store.dispatch(createNote());
    };
  }

  /** Two steps, both UI: the first click arms the button, the second deletes. */
  removeNote(id: string, armed: string): Reader<Deps, void> {
    return ([store]) => store.dispatch(armed === id ? deleteNote(id) : arm(id));
  }
}

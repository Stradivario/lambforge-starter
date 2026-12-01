import { validateNote } from '@starter/shared';
import { produce } from 'immer';
import { on, reducer } from 'ts-action';

import {
  arm,
  createNote,
  deleteFailed,
  deleteNote,
  disarm,
  enterNotes,
  failed,
  noteCreated,
  noteDeleted,
  noteEventReceived,
  notesLoaded,
  setDraft,
} from './notes-actions';
import { emptyDraft, initialNotesState, NotesState } from './notes-state';

/**
 * Pure: state + action -> state. No requests, no timers, no DOM - those are
 * effects (notes-effects.ts). `validateNote` is the SAME rule the API
 * enforces (`@starter/shared`), so the reducer and the effect cannot disagree
 * about whether a draft is sent.
 */
const without = (notes: NotesState['notes'], id: string) =>
  (notes ?? []).filter((n) => n.id !== id);

export const notesReducer = reducer<NotesState>(
  initialNotesState,

  on(enterNotes, (s) =>
    produce(s, (d) => {
      d.error = '';
      d.armed = '';
    }),
  ),
  on(notesLoaded, (s, { payload }) =>
    produce(s, (d) => {
      d.notes = payload;
      d.error = '';
    }),
  ),
  on(failed, (s, { payload }) =>
    produce(s, (d) => {
      d.saving = false;
      d.error = payload;
    }),
  ),

  on(setDraft, (s, { payload }) =>
    produce(s, (d) => {
      Object.assign(d.draft, payload);
      d.error = '';
    }),
  ),
  on(createNote, (s) =>
    produce(s, (d) => {
      const problem = validateNote(s.draft);
      d.error = problem ?? '';
      d.saving = !problem;
    }),
  ),
  on(noteCreated, (s, { payload }) =>
    produce(s, (d) => {
      // the live event of our own create may have arrived first
      d.notes = [payload, ...without(s.notes, payload.id)];
      d.draft = emptyDraft;
      d.saving = false;
    }),
  ),

  on(arm, (s, { payload }) =>
    produce(s, (d) => {
      d.armed = payload;
    }),
  ),
  on(disarm, (s, { payload }) =>
    s.armed === payload
      ? produce(s, (d) => {
          d.armed = '';
        })
      : s,
  ),
  on(deleteNote, (s, { payload }) =>
    produce(s, (d) => {
      d.armed = '';
      d.error = '';
      d.deleting.push(payload);
    }),
  ),
  on(noteDeleted, (s, { payload }) =>
    produce(s, (d) => {
      d.notes = (s.notes ?? []).filter((n) => n.id !== payload);
      d.deleting = s.deleting.filter((id) => id !== payload);
    }),
  ),
  on(deleteFailed, (s, { payload }) =>
    produce(s, (d) => {
      d.deleting = s.deleting.filter((id) => id !== payload.id);
      d.error = payload.message;
    }),
  ),

  // Live events are idempotent: this tab's own changes come back as events
  // too (before or after the mutation's answer), and must change nothing.
  on(noteEventReceived, (s, { payload }) => {
    if (s.notes === null) return s; // not loaded yet: the load will have it
    const known = s.notes.some((n) => n.id === payload.noteId);
    if (payload.type === 'CREATED' && payload.note && !known) {
      const note = payload.note;
      return produce(s, (d) => {
        d.notes = [note, ...s.notes!];
      });
    }
    if (payload.type === 'DELETED' && known) {
      return produce(s, (d) => {
        d.notes = without(s.notes, payload.noteId);
        if (s.armed === payload.noteId) d.armed = '';
      });
    }
    return s;
  }),
);

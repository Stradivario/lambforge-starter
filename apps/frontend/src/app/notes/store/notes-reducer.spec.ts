import type { INote } from '@introspection/index';

import {
  arm,
  createNote,
  deleteFailed,
  deleteNote,
  disarm,
  noteCreated,
  noteDeleted,
  noteEventReceived,
  notesLoaded,
  setDraft,
} from './notes-actions';
import { notesReducer } from './notes-reducer';
import { initialNotesState, NotesState } from './notes-state';

const note = (id: string, title = id): INote => ({
  id,
  title,
  body: '',
  createdAt: '2026-01-01T00:00:00.000Z',
});

/** A reducer is a pure function: call it with a state and an action. */
describe('notesReducer', () => {
  const reduce = (state: NotesState, ...actions: { type: string }[]) =>
    actions.reduce((s, a) => notesReducer(s, a as never), state);

  it('refuses an invalid draft with the shared rule’s message', () => {
    const state = reduce(initialNotesState, createNote());
    expect(state.saving).toBe(false);
    expect(state.error).toBe('A note needs a title.');
  });

  it('marks a valid draft as saving and clears it once created', () => {
    const saving = reduce(
      initialNotesState,
      notesLoaded([note('a')]),
      setDraft({ title: 'VAT' }),
      createNote(),
    );
    expect(saving).toMatchObject({ saving: true, error: '' });

    const done = reduce(saving, noteCreated(note('b', 'VAT')));
    expect(done.notes?.map((n) => n.id)).toEqual(['b', 'a']);
    expect(done).toMatchObject({
      saving: false,
      draft: { title: '', body: '' },
    });
  });

  it('typing clears the error', () => {
    const state = reduce(
      initialNotesState,
      createNote(),
      setDraft({ title: 'x' }),
    );
    expect(state.error).toBe('');
  });

  it('delete is two steps: arm, then delete', () => {
    const loaded = reduce(initialNotesState, notesLoaded([note('a')]));
    const armed = reduce(loaded, arm('a'));
    expect(armed.armed).toBe('a');
    // a stale timer for another note does not disarm this one
    expect(reduce(armed, disarm('other')).armed).toBe('a');
    expect(reduce(armed, disarm('a')).armed).toBe('');

    const deleting = reduce(armed, deleteNote('a'));
    expect(deleting).toMatchObject({ armed: '', deleting: ['a'] });
    expect(reduce(deleting, noteDeleted('a'))).toMatchObject({
      notes: [],
      deleting: [],
    });
  });

  it('a failed delete keeps the note and shows why', () => {
    const state = reduce(
      initialNotesState,
      notesLoaded([note('a')]),
      deleteNote('a'),
      deleteFailed({ id: 'a', message: 'Note "a" was not found' }),
    );
    expect(state.notes).toHaveLength(1);
    expect(state).toMatchObject({
      deleting: [],
      error: 'Note "a" was not found',
    });
  });

  it('returns the same state object for an action that changes nothing', () => {
    const loaded = reduce(initialNotesState, notesLoaded([note('a')]));
    expect(reduce(loaded, disarm('a'))).toBe(loaded);
  });

  describe('live events (noteEvents subscription)', () => {
    const loaded = reduce(initialNotesState, notesLoaded([note('a')]));
    const created = (id: string) =>
      noteEventReceived({ type: 'CREATED', noteId: id, note: note(id) });
    const deleted = (id: string) =>
      noteEventReceived({ type: 'DELETED', noteId: id, note: null });

    it('adds a note created elsewhere, newest first', () => {
      expect(reduce(loaded, created('b')).notes?.map((n) => n.id)).toEqual([
        'b',
        'a',
      ]);
    });

    it('removes a note deleted elsewhere and disarms its button', () => {
      const state = reduce(loaded, arm('a'), deleted('a'));
      expect(state).toMatchObject({ notes: [], armed: '' });
    });

    it('our own change coming back as an event changes nothing', () => {
      // event after the mutation's answer
      const own = reduce(loaded, noteCreated(note('b')));
      expect(reduce(own, created('b'))).toBe(own);
      // event BEFORE the mutation's answer: still one copy
      const early = reduce(loaded, created('b'), noteCreated(note('b')));
      expect(early.notes?.map((n) => n.id)).toEqual(['b', 'a']);
      // a delete we already applied
      expect(reduce(loaded, deleted('gone'))).toBe(loaded);
    });

    it('is ignored until the list is loaded', () => {
      expect(reduce(initialNotesState, created('b'))).toBe(initialNotesState);
    });
  });
});

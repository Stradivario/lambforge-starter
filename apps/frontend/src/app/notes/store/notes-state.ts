import type { INote } from '@introspection/index';

export interface NoteDraftState {
  title: string;
  body: string;
}

/**
 * The notes screen - one store for the whole feature (`NotesStore`). It is a
 * singleton, so it outlives the page component the router re-creates on
 * every navigation: coming back shows the last list at once while it reloads.
 */
export interface NotesState {
  /** null = not loaded yet (shows "Loading"), [] = loaded and empty. */
  notes: INote[] | null;
  /** The form (controlled by the store: inputs render `draft`). */
  draft: NoteDraftState;
  /** A create request is in flight. */
  saving: boolean;
  /** Ids being deleted. */
  deleting: string[];
  /** The delete button waiting for its second click (a note id). */
  armed: string;
  /** What the user must fix or know (validation, a failed request). */
  error: string;
}

export const emptyDraft: NoteDraftState = { title: '', body: '' };

export const initialNotesState: NotesState = {
  notes: null,
  draft: emptyDraft,
  saving: false,
  deleting: [],
  armed: '',
  error: '',
};

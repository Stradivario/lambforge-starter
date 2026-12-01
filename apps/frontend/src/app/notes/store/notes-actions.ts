import { action, payload } from 'ts-action';

import type { INote, INoteEvent } from '@introspection/index';

import type { NoteDraftState } from './notes-state';

/**
 * One action per thing that happens, named for what happened - and one
 * action + one effect per API operation, named after it (`createNote` ->
 * `createNote$` -> `create-note.mutation.graphql`). Never a generic
 * `run(operation)`.
 */

// --- the page ---
/** The notes page was opened: (re)load the list. */
export const enterNotes = action('[notes] enter');
export const notesLoaded = action('[notes] loaded', payload<INote[]>());
/** A request failed (the message is shown as is). */
export const failed = action('[notes] failed', payload<string>());

// --- the form ---
export const setDraft = action(
  '[notes] draft',
  payload<Partial<NoteDraftState>>(),
);
/** Save the draft (refused in the reducer when the shared rule says no). */
export const createNote = action('[notes] create');
export const noteCreated = action('[notes] created', payload<INote>());

// --- delete: the first click arms the button, the second deletes ---
export const arm = action('[notes] arm', payload<string>());
export const disarm = action('[notes] disarm', payload<string>());
export const deleteNote = action('[notes] delete', payload<string>());
export const noteDeleted = action('[notes] deleted', payload<string>());
/** A delete failed: the note stays, the message is shown. */
export const deleteFailed = action(
  '[notes] delete failed',
  payload<{ id: string; message: string }>(),
);

// --- live: the same account changed its notes somewhere else ---
/** An event of the `noteEvents` subscription. */
export const noteEventReceived = action(
  '[notes] event received',
  payload<INoteEvent>(),
);

export type NotesAction = ReturnType<
  | typeof enterNotes
  | typeof notesLoaded
  | typeof failed
  | typeof setDraft
  | typeof createNote
  | typeof noteCreated
  | typeof arm
  | typeof disarm
  | typeof deleteNote
  | typeof noteDeleted
  | typeof deleteFailed
  | typeof noteEventReceived
>;

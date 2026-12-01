/**
 * Rules of a note, shared by the API (it enforces them) and the frontend
 * (it shows the same message before sending). Pure: no framework, no
 * `process.env`, no I/O - so both sides bundle it and specs need no setup.
 *
 * The input is a minimal structural view, so the API (generated
 * `INoteInput`) and a form model call it without casts.
 */
export const NOTE_TITLE_MAX = 120;
export const NOTE_BODY_MAX = 4000;

export interface NoteDraft {
  title?: string | null;
  body?: string | null;
}

/** The first problem with a draft as a sentence a user can act on, or null. */
export function validateNote(draft: NoteDraft): string | null {
  const title = draft.title?.trim() ?? '';
  const body = draft.body ?? '';
  if (!title) return 'A note needs a title.';
  if (title.length > NOTE_TITLE_MAX) {
    return `The title is ${title.length} characters; the limit is ${NOTE_TITLE_MAX}.`;
  }
  if (body.length > NOTE_BODY_MAX) {
    return `The text is ${body.length} characters; the limit is ${NOTE_BODY_MAX}.`;
  }
  return null;
}

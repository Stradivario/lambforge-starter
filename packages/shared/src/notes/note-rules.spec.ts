import { NOTE_TITLE_MAX, validateNote } from './note-rules';

describe('validateNote', () => {
  it('accepts a title with an empty body', () => {
    expect(validateNote({ title: 'Call the bank', body: '' })).toBeNull();
  });

  it('refuses a missing or blank title', () => {
    expect(validateNote({ body: 'text' })).toBe('A note needs a title.');
    expect(validateNote({ title: '   ' })).toBe('A note needs a title.');
  });

  it('names the limit when the title is too long', () => {
    const title = 'x'.repeat(NOTE_TITLE_MAX + 1);
    expect(validateNote({ title })).toContain(`the limit is ${NOTE_TITLE_MAX}`);
  });
});

---
name: dynamic-forms
description: Backend-defined forms - a form is a definition in packages/shared/src/forms (fields, types, rules, conditions, options), its texts in both languages next to it, the API serves it with `form(name)` in the caller's language AND validates the mutation input with the same `validateForm`, the page renders it with `<dynamic-form>` and keeps values + errors in its store. USE BEFORE adding or changing a data-entry form, a field, a validation rule or a field's text, or when the page and the API disagree on what is valid.
---

# Backend-defined forms

Doc: `docs/features/dynamic-forms.md`. One definition, three users: the API
serves it, the API validates with it, the page renders and validates with
it. A new field is a change in `packages/shared/src/forms` - not in a page,
not in a service. The forms today: `todo` (todos page: add / edit) and
`announcement` (admin page, tab "announce").

## Pieces

| Piece | Where |
|---|---|
| The model (`FieldDef`, `FormDef`), the forms (`TODO_FORM`, `ANNOUNCEMENT_FORM`, `FORMS`), the rules (`validateForm`, `isVisible`, `formInput`, `initialValues`, `formView`) | `packages/shared/src/forms/index.ts` |
| Every text: labels, placeholders, hints, options, messages - `en` + `bg` | `packages/shared/src/forms/texts.ts` (`<form>.<field>`, `.placeholder`, `.hint`, `.error`, `.<OPTION>`) |
| `form(name)` - the definition in the caller's language (`FormDefinition`) | `apps/api/src/app/forms/` (served with `account`) |
| The server-side check | the service, first: `todos.service.ts` `check()`, `admin.service.ts` `announce()` |
| `<dynamic-form>` - a CONTROLLED element (no state of its own) | `apps/frontend/src/app/shared/components/dynamic-form/` |
| The served form -> the shared rules (enum NAMES -> values) | `apps/frontend/src/app/core/forms` (`defOf`, `typeOf`) |

## Field model

`type`: text, textarea, number, money (decimal comma or point, > 0), date
(YYYY-MM-DD), email, select, checkbox. `required`, `min`, `max`,
`maxLength`, `pattern`; `options` (fixed values, labels
`<form>.<field>.<VALUE>`) OR `optionsFrom: 'users'` (`OPTION_SOURCES`: the
PAGE passes them in `.options`, the API passes the allowed ids itself);
`visibleWhen: { field, in }`; `value` (start); `half` (half a row on a wide
screen). Example: `announcement.userId` is a `users` select shown only when
`audience` is `ONE`.

Rules that matter:
- A HIDDEN field counts as empty: not validated, not sent (`formInput`).
- `<form>.<field>.error` replaces only the "missing / choose / not one of
  the options" message; "too long", "not a date" keep their precise text.
- `formInput` sends trimmed values, numbers as numbers, checkboxes as
  booleans, and leaves empty fields out - an EDIT that must clear a field
  sends it explicitly (`toTodoInput` in `todos/store/todos-state.ts`).
- GraphQL enums arrive as NAMES (`SELECT`, `USERS`): always go through
  `defOf(form)` / `typeOf(field)` in the page.
- Never a JSON scalar: the definition is typed GraphQL.

## Recipe: a new form

1. `packages/shared/src/forms/index.ts`: `export const X_FORM: FormDef =
   { name: 'x', fields: [...] }`, add it to `FORMS`; texts in `texts.ts`
   (both languages - `bg` must have every `en` key). A case in
   `forms.spec.ts`, then `npm run build:shared`.
2. The API service of the mutation: `validateForm(X_FORM, input, user.lang,
   allowed?)` before anything else, refuse with the first message
   (`Boom.badRequest`); keep checks the form cannot express (ownership,
   state) after it.
3. The page's store (`todos/store` is the model): state
   `form: IFormDefinition | null`, `draft: FormValues`, `problems:
   FormErrors`, `saving`; load `form.query.graphql` with `{ name: 'x' }` in
   the page's `readAll`; `setDraft` merges and deletes the edited field's
   problem; the save effect runs `validateForm(defOf(form), draft, lang,
   { users })` first and emits `problemsFound(problems)` without a request,
   else writes `formInput(defOf(form), draft)` (`saveTodo$`, `announce$`).
4. The page:
   ```ts
   html`<dynamic-form prefix="todo-form" .form=${s.form} .values=${s.draft}
     .errors=${s.problems} ?disabled=${s.saving}
     @field-change=${(e: FieldChange) =>
       this.act(setDraft({ [e.detail.name]: e.detail.value }))([store])}
     @form-submit=${act(saveTodo())}>
     <div slot="actions" class="toolbar">
       <button class="btn primary" type="button" @click=${act(saveTodo())}>…</button>
     </div>
   </dynamic-form>`
   ```
   With `optionsFrom`: `.options=${{ users: s.users.map((u) => ({ value:
   u.userId, label: u.name || u.email })) }}` (admin page). Buttons in the
   slot are `type="button"` with a click handler: a light-DOM button is NOT
   part of the form inside the element's shadow root.
5. Tests: the e2e mock answers `form` from the shared definition
   (`formDefinition(name)` in `e2e/support/mocks/factories.ts`); test ids
   are `<prefix>-<field>` and `<prefix>-error-<field>` (`todo-form-title`,
   `announce-error-userId`). An API e2e case that the API refuses with the
   same message (`apps/api/e2e/todos.e2e-spec.ts`).

Pick a `prefix` no other test id on the page starts with (`todo-form`, not
`todos`: the page's own ids are `todos-*`).

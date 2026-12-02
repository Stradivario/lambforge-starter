# Backend-defined forms

**Status:** built 2026-12-02 · **Feature:** `dynamic-forms` · skill
`dynamic-forms`.

A form is defined once, in `@starter/shared`: fields, types, rules,
conditions, options, texts in both languages. The API serves it
(`form(name)`, in the caller's language) and validates the mutation input
with the same rules; the page renders it with `<dynamic-form>` and shows the
same messages before anything is sent.

## How it works

```
packages/shared/src/forms   FORMS = { todo: TODO_FORM, announcement: ANNOUNCEMENT_FORM }
   |                         validateForm(def, values, lang, allowed?) -> { field: message }
   |
   +-> API  form(name)       formView(def, lang): labels, placeholders, hints, options in the reader's language
   |        the service      validateForm(...) again - the first problem is the refusal
   |
   +-> page  readAll(..., form.query.graphql) -> defOf(form) -> validateForm in the store's effect
             <dynamic-form .form .values .errors .options>  (controlled: the store holds values + errors)
```

- **Field types** (`FIELD_TYPES`): `text`, `textarea`, `number`, `money`,
  `date`, `email`, `select`, `checkbox`. Rules: `required`, `min`, `max`,
  `maxLength`, `pattern`; `options` (fixed, labels `<form>.<name>.<VALUE>`)
  or `optionsFrom: 'users'` (the page supplies them; the API checks the value
  against what the caller may pick - `validateForm(..., { users })`);
  `visibleWhen: { field, in }` (a hidden field is neither validated nor
  sent); `value` (the starting value, `initialValues`); `half` (layout).
- **Texts** (`texts.ts`, en + bg): `<form>.<field>`, `.placeholder`,
  `.hint`, `.error`. A missing text shows as its raw key.
- **Input**: `formInput(def, values)` turns the values into the mutation's
  input (only visible fields).
- GraphQL sends field types upper case; `typeOf` (`core/forms`) lowers them.

| Form | Used by | Server check |
|---|---|---|
| `todo` | the todos page (create / edit) | `TodosService.check` (create; update checks the whole todo as it would be) |
| `announcement` | the admin panel's Announce tab | `AdminService.announce` (with the recorded users as `allowed.users`) |

## Files

| Piece | Where |
|---|---|
| definitions + rules | `packages/shared/src/forms/index.ts`, texts `texts.ts` (+ `forms.spec.ts`) |
| `form(name)` | `apps/api/src/app/forms/` (served with `account`, USER) |
| renderer | `apps/frontend/src/app/shared/components/dynamic-form/` |
| served form -> rules | `apps/frontend/src/app/core/forms/form-def.ts` (`defOf`, `typeOf`) |
| the document | `apps/frontend/src/app/core/providers/account/queries/form.query.graphql` |

## A new form

1. A `FormDef` in `packages/shared/src/forms/index.ts`, registered in
   `FORMS`; its texts in BOTH languages in `texts.ts`.
2. The service validates the mutation's input with `validateForm` and
   refuses with the first problem.
3. The page reads `form(name: "...")` with its data (one request), keeps
   values + errors in its store, validates in the effect before sending,
   renders `<dynamic-form>`.
4. `npm run build:shared`; specs: `forms.spec.ts` style + an API e2e case.

## How to test

```bash
npx nx test shared -- forms          # views in both languages, rules, allowed options, hidden fields
npm run e2e:api                      # todos.e2e-spec, admin.e2e-spec: the API refuses with the form's messages
npx nx e2e frontend -- todos.spec.ts admin.spec.ts
```

## How to debug

- The page accepts what the API refuses (or the reverse) -> the page is not
  validating with `defOf(form)` of the SERVED form, or the service skipped
  `validateForm`.
- A field shows its raw name -> its text is missing in `texts.ts`.
- `<name> was not found` from `form(name)` -> the form is not in `FORMS`.

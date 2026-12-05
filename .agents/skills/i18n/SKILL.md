---
name: i18n
description: English and Bulgarian everywhere - the API's messages and notification texts in packages/shared/src/i18n (the caller's language from x-lang), form texts in packages/shared/src/forms/texts.ts, the interface dictionaries in apps/frontend/src/app/core/i18n/dict, translate(lang) and label() in components, dates / money. USE BEFORE adding any user-facing text, an error message, a notification type, an enum value, a new language, or when a text shows in the wrong language or as a raw key.
---

# Languages (EN / BG)

Doc: `docs/features/i18n.md`. One rule: **no literal user-facing string in a
service or a template.** Every dictionary is typed - a key missing in
Bulgarian does not compile, and a spec on each side checks they are complete.
English is the default (`DEFAULT_LANG`); `Lang` / `LANGS` are in
`packages/shared/src/i18n/translate.ts`.

| Text | Lives in | Language chosen by |
|---|---|---|
| What the API says: refusals, `thing.*` names, notification titles / bodies, the e-mail footer | `packages/shared/src/i18n/messages.ts` (`MESSAGES`, `message(lang, key, params)`) | the caller: `x-lang` -> `context.user.lang`; no header -> `accept-language` `bg` or English (a machine) |
| Form labels, hints, options, validation messages | `packages/shared/src/forms/texts.ts` (skill `dynamic-forms`) | the caller (`form(name)` is served translated) |
| The interface: labels, buttons, hints, enum labels | `apps/frontend/src/app/core/i18n/dict/<feature>.ts`, merged in `i18n.ts` | the person: the switch in the shell, `localStorage.lang`; else `APP_LANG`, else the browser's, else English |
| Notifications in the bell / push / e-mail | `notificationText(lang, n)` from the same `MESSAGES` (`notification.<TYPE>.title|body`) | bell: the reader's page language (stored as facts); e-mail / push: `Notifier.send({ language })`, default English |

## API side (`packages/server/src/base/errors.ts`)

```ts
throw notFound(user.lang, 'thing.todo');                          // "The todo was not found..."
throw refusal(user.lang, 'error.admin-only', undefined, 'forbidden');
return refuse(user.lang, problem);    // a shared rule's Problem { key, params } as a failed stream
```

- A new sentence: a key in `en` AND `bg` of `messages.ts`
  (`error.<area>.<what>`, `thing.<name>`, `notification.<TYPE>.title|body`),
  `{name}` placeholders. A sentence the person can act on.
- A new notification type: `NOTIFICATION_TYPES` in
  `packages/shared/src/i18n/notifications.ts` (facts: `actor`, `subject`,
  `detail`, `amount`, `dueDate`, `count`), its category in
  `packages/shared/src/notify`, the title + body here.
- The web app sends `x-lang` on every request AND in the socket's
  connection params (`core/core.module.ts`, `requestLang()`); the gateway
  forwards it (`apps/gateway/src/index.ts`).

## Interface side

```ts
State(this: TodosPageComponent, [store, app]) {
  store.dispatch(enterTodos());
  return app.withContext(store.select((s) => s));        // adds lang + context
},
Render: ([store]) => function (this: TodosPageComponent, s: Model) {
  const t = translate(s.lang);
  return html`<h1>${t('todos.title')}</h1>
    <span class="badge">${label(t, 'todos.priority', todo.priority)}</span>
    <span>${t('common.days-left', { count: 3 })}</span>`;
}
```

- A feature's keys ONLY in `dict/<feature>.ts`, prefixed `<feature>.`
  (`todos.*`, `profile.*`, `admin.*`, `notifications.*`); add the file to
  `DICTIONARIES` in `i18n.ts`. Shared words: `common.*`, `nav.*`, `shell.*`
  in `dict/common.ts`.
- An API enum's label sits with the feature that shows it:
  `label(t, 'todos.priority', 'HIGH')` -> `todos.priority.HIGH`; the audit
  trail's `activity.<ACTION>` (`ACTIVITY_ACTIONS`) in `dict/todos.ts`.
- `translate(lang)` returns the SAME function per language, so a view model
  with `lang` stays shallow-equal: a page re-renders only on a real change.
- A message from the API is shown as it is (`messageOf(e)` from
  `@core/helpers`) - it is already in the person's language.
- Formatting from `@starter/shared`: `formatDate` (`14.12.2026`),
  `formatMoney(lang, amount)`, `daysUntil(due, today)`.
- A public page without the app store: `translate(requestLang())`
  (`welcome-page.component.ts`).

## A new enum value

The API enum (`*.types.ts`, with a description) -> `npm run introspect` ->
its label in the feature's dictionary (both languages) -> the mock factory
if a spec needs it.

## A third language

`Lang` + `LANGS` in `packages/shared/src/i18n/translate.ts`, a third map in
`messages.ts` and `forms/texts.ts`, a third object in every `dict/` file;
the switch in `app-shell` reads `LANGS`. The types tell you what is missing.

## Verify

```bash
npx nx test shared      # every message and form text in both languages
npx nx test frontend    # every dictionary in both languages, no duplicate key
npm run e2e:frontend    # shell.spec.ts switches the language (state.langs)
```

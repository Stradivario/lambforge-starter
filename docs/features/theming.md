# Theming and branding

**Status:** built 2026-12-02 · **Feature:** `theming` · skill `theming`.

Five themes (Ledger, Ledger dark, Forge, Paper, Slate) chosen in the user
menu, and a brand that is configuration: name, tagline, logo, default theme,
offered themes, brand colour, default language - at build time or at run
time, without touching code.

| Setting | Meaning |
|---|---|
| `APP_NAME` | the header, the page title, the sign-in card (default "Lambforge starter") |
| `APP_TAGLINE` | one line under the name on the sign-in card |
| `APP_LOGO_URL` | an image instead of the built-in mark |
| `APP_THEME` | the theme a new visitor gets (`ledger`, `ledger-dark`, `forge`, `paper`, `slate`) |
| `APP_THEMES` | comma-separated theme ids the picker offers (empty = all) |
| `APP_PRIMARY` | a brand colour that replaces `--primary` in every theme |
| `APP_LANG` | the language a new visitor gets (`en` / `bg`; default: the browser's) |

**Where:** build time - a `web` object in `lambforge.project.json` (the
deploy passes its keys to Parcel; `process.env.X` is inlined); run time -
`dist/lambforge-config.json` (the build writes `{}`; a key there wins over
the build, so one bundle can serve several brands). Read in
`apps/frontend/src/app/environment.ts`. The API's `APP_NAME` (e-mails) is
separate: the `environment` secret.

**Rule:** colours only from `var(--x)`; a theme is a set of CSS variables on
`<html data-theme>` (`core/theme/themes.ts`); the building blocks of a page
(`.btn`, `.card`, `.field`...) live in `shared/styles`.

## Files

`apps/frontend/src/app/environment.ts`, `core/theme/` (`themes.ts`,
`theme.ts`, `themes.spec.ts`), `shared/styles/` (`theme.ts`, `monogram.ts`),
`shared/icons/{index,logo}.ts`, `src/static/favicon.svg`, `src/index.html`
(typefaces, the early theme attribute), `src/manifest.webmanifest` (PWA
colours and name, `pwa.md`).

## How to test

```bash
npx nx test frontend                    # themes.spec, monogram.spec
npx nx e2e frontend -- shell.spec.ts    # "the theme is chosen in the user menu and survives a reload"
```

## How to debug

- A colour that ignores the theme = a literal in a component - only
  `var(--x)` is allowed.
- A branding value not applied after a deploy = it was set in the wrong
  place: build time needs a redeploy of `web`, run time needs
  `dist/lambforge-config.json` on the site.

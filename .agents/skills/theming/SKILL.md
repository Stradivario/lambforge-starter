---
name: theming
description: How the web app looks and how the look is configured - themes as CSS-variable sets on <html data-theme>, the brand by environment variables (APP_NAME, APP_TAGLINE, APP_LOGO_URL, APP_THEME, APP_THEMES, APP_PRIMARY, APP_LANG) at build time or in /lambforge-config.json at run time, the building blocks of a page (shared/styles), the logo, the typefaces. USE BEFORE styling a page or component, adding a theme or a colour, rebranding a deployment, or when a colour does not follow the theme.
---

# Themes, brand and the look

Doc: `docs/features/theming.md`. Code: `apps/frontend/src/app/core/theme/`
(`themes.ts`, `theme.ts`), `shared/styles/` (`theme.ts`, `monogram.ts`),
`shared/icons/` (`icon`, `logo`), `environment.ts`.

## How a theme works

A theme = one set of CSS variables (`THEMES` in `core/theme/themes.ts`:
`ledger`, `ledger-dark`, `forge`, `paper`, `slate`). `installThemes()` puts
every theme in ONE global stylesheet keyed by `:root[data-theme='<id>']`;
custom properties cross shadow roots, so every component follows. Switching
= `setTheme(id)` to the app store (the user menu) -> `applyTheme` sets one
attribute on `<html>`, `localStorage['theme-preference']` remembers it.
A new visitor: `APP_THEME`, else the first offered theme matching the
system's light / dark setting.

**Rule: a component never contains a colour.** Only `var(--x)`:

| Group | Variables |
|---|---|
| Brand | `--primary` `--primary-hover` `--text-on-primary` `--accent` |
| Status | `--danger` `--success` `--warning` `--info`, `--status-{danger,success,warning,info}-{bg,fg}` |
| Surfaces | `--surface-base` (page) `--surface-mid` `--surface-panel` (cards) `--surface-floating` (menus) |
| Text | `--text-main` `--text-body` `--text-muted` |
| Lines | `--border-default` `--border-subtle` `--border-hover` |
| Sidebar | `--sidebar-bg` `--sidebar-text` `--sidebar-muted` `--sidebar-active-bg` `--sidebar-active-text` `--sidebar-border` |
| Tables / nav | `--table-header-bg` `--table-row-hover` `--nav-hover-bg` |
| Monograms | `--avatar-sat` `--avatar-bg-l` `--avatar-fg-l` (the hue comes from the name) |
| Shadows | `--shadow-sm` `--shadow-md` `--shadow-lg` |
| Shape / type (same in every theme, `SHARED`) | `--radius-{sm,md,lg,full}` `--font` `--font-display` `--font-mono` |

A new theme: an entry in `THEMES` (`id`, `label`, `dark`, `preview`,
`vars`) with EVERY variable of `THEME_VARIABLES` (`themes.spec.ts` fails
otherwise). A new colour variable: add it to `THEME_VARIABLES` and to every
theme.

## The brand is configuration

| Setting | Does |
|---|---|
| `APP_NAME` | the name in the sidebar, the sign-in card, the tab title (default "Lambforge starter") |
| `APP_TAGLINE` | the line at the foot of the sidebar |
| `APP_LOGO_URL` | an image instead of the built-in mark + name |
| `APP_THEME` | the theme of a new visitor |
| `APP_THEMES` | comma-separated ids the picker offers (empty = all) |
| `APP_PRIMARY` | a brand colour that replaces `--primary` / `--primary-hover` in every theme |
| `APP_LANG` | the language of a new visitor (`en` / `bg`) |

Two sources, read in `environment.ts` (a run-time key wins):
1. **Build time** - `process.env.X` inlined by Parcel. The deploy
   (`scripts/deploy-lambdas.mjs`, lambda `web`) passes the `web` object of
   `lambforge.project.json`.
2. **Run time** - `/lambforge-config.json` next to `index.html` (the build
   ships `{}`), fetched before the app starts: one build, several brands.
   Not read on `localhost`.

Everything here ships to the browser: never a secret.

## Building a page

Build from `shared/styles/theme.ts` (put `theme` first in `styles`):

```ts
html`<app-shell protected>
  <div class="page-head">
    <span class="eyebrow">${s.context?.name ?? ''}</span>
    <h1 data-testid="todos-heading">${t('todos.title')}</h1>
    <button class="btn primary">${icon('plus', 16)} ${t('todos.new')}</button>
    <p class="lead">${t('todos.lead')}</p>
  </div>
  <div class="tabs" role="tablist"><button class="tab active">…</button></div>
  <section class="card">…</section>
  <section class="card flush"><table class="table">…</table></section>
</app-shell>`
```

`.btn` (`.primary .ghost .danger .danger.armed .small .icon-only`) ·
`.field` + `.input` · `.check` · `.grid` · `.row` · `.stack` · `.toolbar` ·
`.chips` · `.badge` (`.ok .warn .bad .info` - there is no `.badge.danger`) ·
`.stamp` (a kind, mono, outlined; `.warn`) · `.avatar` +
`monogram(name)` + `style="--h:${hue(name)}"` (a person) · `.num` / `.mono`
(numbers, dates) · `.tabs` / `.tab` · `.progress` · `.empty` · `.error` /
`.notice` · `.muted` `.small` · `.spacer`.

- Icons: `icon('name', size)` from `@shared/icons` (line icons,
  `currentColor`); a new one goes in `shared/icons/index.ts`.
- The mark: `logo(size)` (`shared/icons/logo.ts`) - a lambda on a seal,
  drawn with theme variables; `src/static/favicon.svg` is the same with
  fixed colours, and the PWA icons are rendered from it
  (`node apps/frontend/scripts/generate-pwa-assets.mjs`). Replace it with
  your own, or set `APP_LOGO_URL`.
- Typefaces (Onest, Source Serif 4, JetBrains Mono, with Cyrillic) are
  loaded in `src/index.html`; without network the stacks fall back to
  system fonts.
- Phone width: the theme collapses layouts under 720px; nothing may cover
  what a person taps - the e2e `phone` project runs every spec.

## Verify

`npx nx test frontend` (`themes.spec.ts`: every theme complete),
`npm run e2e:frontend` (`shell.spec.ts`: the theme is chosen in the user
menu and survives a reload), and look at it in the browser at both widths.

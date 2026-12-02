import { html, TemplateResult } from '@rxdi/lit-html';

/**
 * The mark of the starter: a lambda (λ) - the function at the heart of
 * Lambforge - on a seal with one corner cut, with a spark of the accent
 * colour. Replace it with your own (or set `APP_LOGO_URL`).
 *
 * It is drawn with the theme's colours (`--primary`, `--text-on-primary`,
 * `--accent`), so it follows the theme and a deployment's brand colour
 * (`APP_PRIMARY`). The same drawing with fixed colours is the favicon
 * (`src/static/favicon.svg`), and the PWA icons are rendered from it
 * (`node apps/frontend/scripts/generate-pwa-assets.mjs`).
 */
export const logo = (size = 32): TemplateResult =>
  html`<svg
    class="logo"
    width=${size}
    height=${size}
    viewBox="0 0 32 32"
    fill="none"
    role="img"
    aria-hidden="true"
  >
    <path
      d="M9 0h14a9 9 0 0 1 9 9v19a4 4 0 0 1-4 4H9a9 9 0 0 1-9-9V9a9 9 0 0 1 9-9z"
      style="fill: var(--primary)"
    ></path>
    <path
      d="M10.5 8.5h3l8 15M16.4 15.2l-5.4 8.3"
      stroke-width="2.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      style="stroke: var(--text-on-primary)"
    ></path>
    <circle cx="23.5" cy="9.5" r="2.2" style="fill: var(--accent)"></circle>
  </svg>`;

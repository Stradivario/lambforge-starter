/**
 * Renders the app's icons from the mark (src/static/favicon.svg) with
 * Playwright's Chromium - run after the logo changes:
 *
 *   node scripts/generate-pwa-assets.mjs
 *
 * Writes src/assets/icons/: icon-<n>.png ("any"), icon-maskable-<n>.png (the
 * mark inside the safe zone on the brand colour), apple-touch-icon.png (180,
 * opaque) and badge-96.png (the white λ on transparent: Android's status
 * bar shows push badges as a silhouette).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'assets', 'icons');
const MARK = readFileSync(join(ROOT, 'src', 'static', 'favicon.svg'), 'utf8');
const BRAND = '#0f6b5c';
const PAPER = '#f4f1e8';

// the λ alone, white: the push badge
const BADGE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <path d="M10.5 8.5h3l8 15M16.4 15.2l-5.4 8.3" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const page = (body, size, background = 'transparent') => `<!doctype html>
<html><body style="margin:0;width:${size}px;height:${size}px;background:${background};display:grid;place-items:center">
${body}</body></html>`;

const svg = (markup, px) =>
  markup.replace('<svg ', `<svg width="${px}" height="${px}" `);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const tab = await browser.newPage();
const shoot = async (html, size, file, omitBackground = true) => {
  await tab.setViewportSize({ width: size, height: size });
  await tab.setContent(html);
  await tab.screenshot({ path: join(OUT, file), omitBackground });
  console.log(`  ${file}`);
};

for (const n of [48, 72, 96, 128, 144, 152, 192, 256, 384, 512]) {
  await shoot(page(svg(MARK, n), n), n, `icon-${n}.png`);
}
// maskable: the platform crops to a circle / squircle - keep the mark in the
// inner 80% on a full-bleed brand square
for (const n of [192, 512]) {
  await shoot(
    page(svg(MARK, Math.round(n * 0.62)), n, BRAND),
    n,
    `icon-maskable-${n}.png`,
    false,
  );
}
await shoot(page(svg(MARK, 150), 180, PAPER), 180, 'apple-touch-icon.png', false);
await shoot(page(svg(BADGE, 96), 96), 96, 'badge-96.png');
await browser.close();

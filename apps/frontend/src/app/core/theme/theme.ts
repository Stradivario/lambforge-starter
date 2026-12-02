import { ENVIRONMENT } from '../../environment';
import { Theme, THEMES, themesCss } from './themes';

export const THEME_STORAGE_KEY = 'theme-preference';

const byId = (id: string | null | undefined) => THEMES.find((t) => t.id === id);

/** The themes the picker offers: all, or the ones `APP_THEMES` names. */
export function availableThemes(allowed = ENVIRONMENT.APP_THEMES): Theme[] {
  const ids = allowed
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const themes = THEMES.filter((t) => ids.includes(t.id));
  return themes.length ? themes : THEMES;
}

/**
 * What a visitor without a preference gets: `APP_THEME`, else the first
 * offered theme that matches the system's light / dark setting.
 */
export function defaultTheme(
  prefersDark = typeof matchMedia !== 'undefined' &&
    matchMedia('(prefers-color-scheme: dark)').matches,
  configured = ENVIRONMENT.APP_THEME,
  offered = availableThemes(),
): Theme {
  return (
    offered.find((t) => t.id === configured) ??
    offered.find((t) => t.dark === prefersDark) ??
    offered[0]
  );
}

/** The stored choice if it is still offered, else the default. */
export function initialTheme(stored: string | null): string {
  const offered = availableThemes();
  return (offered.find((t) => t.id === stored) ?? defaultTheme()).id;
}

/** Once, at start: the stylesheet with every theme + the brand colour. */
export function installThemes(doc: Document = document): void {
  if (doc.getElementById('app-themes')) return;
  const style = doc.createElement('style');
  style.id = 'app-themes';
  style.textContent = themesCss(defaultTheme());
  doc.head.appendChild(style);
}

/** Switch: one attribute, and the whole app repaints. */
export function applyTheme(id: string, doc: Document = document): void {
  const theme = byId(id) ?? defaultTheme();
  const root = doc.documentElement;
  root.setAttribute('data-theme', theme.id);
  // A brand colour (APP_PRIMARY) wins over the theme's own `--primary`.
  if (ENVIRONMENT.APP_PRIMARY) {
    root.style.setProperty('--primary', ENVIRONMENT.APP_PRIMARY);
    root.style.setProperty('--primary-hover', ENVIRONMENT.APP_PRIMARY);
  }
  doc
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme.vars['--surface-panel']);
}

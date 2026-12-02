import { availableThemes, defaultTheme } from './theme';
import { THEME_VARIABLES, THEMES, themesCss } from './themes';

describe('themes', () => {
  it('every theme defines every variable', () => {
    for (const theme of THEMES) {
      expect(Object.keys(theme.vars).sort()).toEqual(
        [...THEME_VARIABLES].sort(),
      );
    }
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it('builds one block per theme, keyed by data-theme', () => {
    const css = themesCss(THEMES[0]);
    for (const theme of THEMES) {
      expect(css).toContain(`:root[data-theme='${theme.id}']`);
    }
    expect(css).toContain('--radius-md');
  });

  it('offers only the configured themes, or all', () => {
    expect(availableThemes('')).toHaveLength(THEMES.length);
    expect(availableThemes('forge, paper').map((t) => t.id)).toEqual([
      'forge',
      'paper',
    ]);
    // a typo must not leave the picker empty
    expect(availableThemes('nope')).toHaveLength(THEMES.length);
  });

  it('picks the configured default, else one that matches the system', () => {
    expect(defaultTheme(false, 'forge', THEMES).id).toBe('forge');
    expect(defaultTheme(true, '', THEMES).dark).toBe(true);
    expect(defaultTheme(false, '', THEMES).dark).toBe(false);
    expect(defaultTheme(true, 'unknown', THEMES).dark).toBe(true);
  });
});

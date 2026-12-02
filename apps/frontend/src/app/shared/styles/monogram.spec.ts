import { hue, monogram } from './monogram';

describe('monogram', () => {
  it('takes the initials, not the legal form', () => {
    expect(monogram('Acme Trading EOOD')).toBe('AT');
    expect(monogram('Акме ЕООД')).toBe('АК');
    expect(monogram('Ivanova & Partners')).toBe('IP');
    expect(monogram('„Бета“ ООД')).toBe('БЕ');
    expect(monogram('')).toBe('?');
  });

  it('gives the same name the same hue', () => {
    expect(hue('Acme')).toBe(hue('Acme'));
    expect(hue('Acme')).not.toBe(hue('Beta'));
    expect(hue('Акме ЕООД')).toBeGreaterThanOrEqual(0);
    expect(hue(null)).toBe(0);
  });
});

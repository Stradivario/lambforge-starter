/**
 * A name's monogram: up to two initials, and a hue that is always the
 * same for the same name - so a person or a thing is recognised in every list before
 * its name is read. Legal forms (ЕООД, OOD...) are not initials.
 */
const FORMS = /^(е?оод|е?ад|ет|сд|кд|eood|ood|ead|ad|et|ltd|llc|gmbh)$/i;

export function monogram(name: string | null | undefined): string {
  const words = (name ?? '')
    .replace(/[„“"'«»]/g, '')
    .split(/[\s&.,-]+/)
    .filter((word) => word && !FORMS.test(word));
  const letters =
    words.length > 1
      ? words[0][0] + words[1][0]
      : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** 0-359, stable for a string. */
export function hue(name: string | null | undefined): number {
  let hash = 0;
  for (const ch of name ?? '') hash = (hash * 31 + ch.codePointAt(0)!) % 360;
  return hash;
}

/** Dates as the API stores them: `YYYY-MM-DD` (days) and ISO strings (moments). */

/** `YYYY-MM-DD` (or a full ISO string) as a UTC date at midnight. */
export function parseDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

/** A UTC date as `YYYY-MM-DD`. */
export const isoDate = (date: Date): string => date.toISOString().slice(0, 10);

/** A real calendar day: `2026-02-30` is not one. */
export function isValidDate(value: string | null | undefined): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return false;
  return isoDate(parseDate(value)) === value.slice(0, 10);
}

/** `date` + `days` (may be negative), as `YYYY-MM-DD`. */
export const addDays = (date: string, days: number): string => {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
};

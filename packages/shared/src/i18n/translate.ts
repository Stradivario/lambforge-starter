/**
 * The languages of the app and the one function that renders a message.
 * Pure and shared: the API answers in the caller's language, the frontend
 * renders its own dictionaries with the same function. A new language:
 * skill `i18n`, "A new language".
 */
export type Lang = 'en' | 'bg';

export const LANGS: Lang[] = ['en', 'bg'];
export const DEFAULT_LANG: Lang = 'en';

export const isLang = (value: unknown): value is Lang =>
  value === 'en' || value === 'bg';

/** `bg-BG,bg;q=0.9` / `EN` / undefined -> a supported language. */
export function toLang(value: string | null | undefined): Lang {
  const code = (value ?? '').trim().slice(0, 2).toLowerCase();
  return isLang(code) ? code : DEFAULT_LANG;
}

export type Params = Record<string, string | number | null | undefined>;

/** `Hello {name}` + { name: 'Ada' } -> `Hello Ada`. Unknown params stay empty. */
export function interpolate(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] === null || params[key] === undefined
      ? ''
      : String(params[key]),
  );
}

export type Dictionary<K extends string> = Record<Lang, Record<K, string>>;

/** A translator over one dictionary: `t(lang, key, params)`. */
export const translator =
  <K extends string>(dictionary: Dictionary<K>) =>
  (lang: Lang, key: K, params?: Params): string =>
    interpolate(dictionary[lang]?.[key] ?? dictionary.en[key] ?? key, params);

const MONEY: Record<Lang, Intl.NumberFormat> = {
  en: new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
  bg: new Intl.NumberFormat('bg-BG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
};

/** `1234.5` -> `1 234,50 EUR` (bg) / `1,234.50 EUR` (en). */
export const formatMoney = (
  lang: Lang,
  amount: number | null | undefined,
  currency = 'EUR',
): string =>
  amount === null || amount === undefined
    ? ''
    : `${MONEY[lang].format(amount)} ${currency}`;

/** `2026-12-14` -> `14.12.2026` (both languages use day first). */
export const formatDate = (date: string | null | undefined): string =>
  date ? `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}` : '';

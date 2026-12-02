import {
  DEFAULT_LANG,
  interpolate,
  isLang,
  Lang,
  Params,
  toLang,
} from '@starter/shared';

import { ENVIRONMENT } from '../../environment';
import { admin } from './dict/admin';
import { common } from './dict/common';
import { notifications } from './dict/notifications';
import { profile } from './dict/profile';
import { todos } from './dict/todos';

/**
 * The interface in English and Bulgarian - static dictionaries, bundled.
 * One file per feature under `dict/` (keys are prefixed with the feature:
 * `todos.title`), merged here. A key is typed: `t('todos.titel')` does not
 * compile, and neither does a key without a Bulgarian text.
 *
 * What the API says (refusals, notification texts) is NOT here: it comes
 * from `@starter/shared` messages, already in the caller's language.
 */
const DICTIONARIES = [common, todos, notifications, profile, admin] as const;

type Dictionary = (typeof DICTIONARIES)[number];
/** Every key of every dictionary. */
export type TextKey = {
  [D in Dictionary as keyof D['en']]: true;
} extends infer M
  ? keyof M & string
  : never;

const merge = (lang: Lang): Record<string, string> =>
  Object.assign({}, ...DICTIONARIES.map((d) => d[lang]));

const TEXTS: Record<Lang, Record<string, string>> = {
  en: merge('en'),
  bg: merge('bg'),
};

export type Translate = (key: TextKey, params?: Params) => string;

const translators: Partial<Record<Lang, Translate>> = {};

/**
 * The translator of a language - the SAME function every time, so a view
 * model that carries it stays shallow-equal and nothing re-renders.
 *
 *   const t = translate(model.lang);
 *   html`<h1>${t('todos.title')}</h1>`
 */
export function translate(lang: Lang): Translate {
  translators[lang] ??= (key, params) =>
    interpolate(TEXTS[lang][key] ?? TEXTS.en[key] ?? key, params);
  return translators[lang] as Translate;
}

/** A key built from a value of the API: `label(t, 'role', 'OWNER')`. */
export const label = (
  t: Translate,
  group: string,
  value: string | null | undefined,
): string => (value ? t(`${group}.${value}` as TextKey) : '');

export const LANG_STORAGE_KEY = 'lang';

/**
 * The language a visitor starts with: their stored choice, else `APP_LANG`,
 * else the browser's when it is one of ours, else English (DEFAULT_LANG).
 */
export function initialLang(
  stored: string | null,
  browser: string = typeof navigator === 'undefined' ? '' : navigator.language,
  configured: string = ENVIRONMENT.APP_LANG,
): Lang {
  if (isLang(stored)) return stored;
  if (isLang(configured)) return configured;
  const code = browser.slice(0, 2).toLowerCase();
  return isLang(code) ? toLang(code) : DEFAULT_LANG;
}

/** What the API is told (`x-lang`): the stored choice, read at request time. */
export const requestLang = (): Lang =>
  initialLang(
    typeof localStorage === 'undefined'
      ? null
      : localStorage.getItem(LANG_STORAGE_KEY),
  );

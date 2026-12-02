import { isValidDate } from '../dates';
import type { Lang, Params } from '../i18n/translate';
import { formText, FormTextKey } from './texts';

export * from './texts';

/**
 * Forms defined ONCE, on the server side of the contract: the API serves a
 * definition (`form(name)`, labels in the caller's language, options the
 * server knows filled in), the browser renders it (`<dynamic-form>`), and
 * BOTH validate with `validateForm` - the same rules, the same messages.
 * A new field is a change here (+ its texts), not in a page.
 */
export const FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'money',
  'date',
  'email',
  'select',
  'checkbox',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/**
 * Options the PAGE supplies from data it already has (e.g. the users the
 * admin page lists). Add a source here when a form needs one; the API checks
 * the value against what the caller may pick (`validateForm(..., allowed)`).
 */
export const OPTION_SOURCES = ['users'] as const;
export type OptionSource = (typeof OPTION_SOURCES)[number];

export interface FieldDef {
  name: string;
  type: FieldType;
  /** Texts: `<form>.<name>`, `.placeholder`, `.hint`, `.error` when present. */
  required?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  pattern?: string;
  /** Fixed options (labels `<form>.<name>.<VALUE>`). */
  options?: readonly string[];
  /** Or: options the page fills (OPTION_SOURCES). */
  optionsFrom?: OptionSource;
  /** Shown only when another field has one of these values. */
  visibleWhen?: { field: string; in: readonly string[] };
  /** The starting value. */
  value?: string;
  /** Half a row on a wide screen (default: the whole row). */
  half?: boolean;
}

export interface FormDef {
  name: string;
  fields: readonly FieldDef[];
}

/** What the API sends: the definition in the reader's language. */
export interface FormView {
  name: string;
  fields: FieldView[];
}
export interface FieldView extends Omit<
  FieldDef,
  'options' | 'visibleWhen' | 'value'
> {
  label: string;
  placeholder: string | null;
  hint: string | null;
  options: { value: string; label: string }[];
  visibleWhen: { field: string; in: string[] } | null;
  value: string | null;
  half: boolean;
  required: boolean;
}

/** Field name -> the message to show ('' / missing = fine). */
export type FormErrors = Record<string, string>;
export type FormValues = Record<
  string,
  string | boolean | number | null | undefined
>;

// --- the forms ---

/** A todo: what the example domain creates and edits. */
export const TODO_FORM: FormDef = {
  name: 'todo',
  fields: [
    { name: 'title', type: 'text', required: true, maxLength: 200 },
    { name: 'notes', type: 'textarea', maxLength: 4000 },
    {
      name: 'priority',
      type: 'select',
      required: true,
      options: ['LOW', 'NORMAL', 'HIGH'],
      value: 'NORMAL',
      half: true,
    },
    { name: 'dueDate', type: 'date', half: true },
    { name: 'remind', type: 'checkbox', value: 'true' },
  ],
};

/**
 * A message from the platform admin: to everyone, or to one user (the
 * field shows only then; its options are the users the admin page lists).
 */
export const ANNOUNCEMENT_FORM: FormDef = {
  name: 'announcement',
  fields: [
    {
      name: 'audience',
      type: 'select',
      required: true,
      options: ['ALL', 'ONE'],
      value: 'ALL',
      half: true,
    },
    {
      name: 'userId',
      type: 'select',
      required: true,
      optionsFrom: 'users',
      visibleWhen: { field: 'audience', in: ['ONE'] },
      half: true,
    },
    { name: 'title', type: 'text', required: true, maxLength: 120 },
    { name: 'body', type: 'textarea', required: true, maxLength: 2000 },
  ],
};

export const FORMS: Record<string, FormDef> = {
  [TODO_FORM.name]: TODO_FORM,
  [ANNOUNCEMENT_FORM.name]: ANNOUNCEMENT_FORM,
};
export const FORM_NAMES = Object.keys(FORMS);

// --- rules both sides run ---

const text = (lang: Lang, form: string, key: string, params?: Params) => {
  const k = `${form}.${key}` as FormTextKey;
  const t = formText(lang, k, params);
  return t === k ? null : t;
};

/** The definition in a language: what `form(name)` answers. */
export function formView(def: FormDef, lang: Lang): FormView {
  return {
    name: def.name,
    fields: def.fields.map((f) => ({
      ...f,
      label: text(lang, def.name, f.name) ?? f.name,
      placeholder: text(lang, def.name, `${f.name}.placeholder`),
      hint: text(lang, def.name, `${f.name}.hint`),
      options: (f.options ?? []).map((value) => ({
        value,
        label: text(lang, def.name, `${f.name}.${value}`) ?? value,
      })),
      visibleWhen: f.visibleWhen
        ? { field: f.visibleWhen.field, in: [...f.visibleWhen.in] }
        : null,
      value: f.value ?? null,
      half: !!f.half,
      required: !!f.required,
    })),
  };
}

type AnyField = Pick<FieldDef, 'visibleWhen'> | Pick<FieldView, 'visibleWhen'>;

/** A hidden field counts as empty - it is neither validated nor sent. */
export const isVisible = (field: AnyField, values: FormValues): boolean =>
  !field.visibleWhen ||
  field.visibleWhen.in.includes(String(values[field.visibleWhen.field] ?? ''));

const blank = (v: unknown) =>
  v === undefined || v === null || String(v).trim() === '';

/** `12,50` and `12.50` are both 12.5. */
export const toNumber = (v: unknown): number =>
  typeof v === 'number'
    ? v
    : Number(
        String(v ?? '')
          .trim()
          .replace(',', '.'),
      );

/**
 * The ONE validation: the page shows it under each field, the API refuses
 * with it. `allowed` = options the page supplied (users...) - the API
 * passes none and checks ownership itself.
 */
export function validateForm(
  def: FormDef,
  values: FormValues,
  lang: Lang,
  allowed: Partial<Record<OptionSource, string[]>> = {},
): FormErrors {
  const errors: FormErrors = {};
  const fail = (field: FieldDef, key: FormTextKey, params?: Params) => {
    // a field's own message (`<form>.<field>.error`) says what is MISSING;
    // every other problem keeps its precise text
    const own =
      key === 'error.required' ||
      key === 'error.choose' ||
      key === 'error.option'
        ? text(lang, def.name, `${field.name}.error`)
        : null;
    errors[field.name] = own ?? formText(lang, key, params);
  };
  for (const field of def.fields) {
    if (!isVisible(field, values)) continue;
    const v = values[field.name];
    if (blank(v) || v === false) {
      if (field.required)
        fail(
          field,
          field.type === 'select' ? 'error.choose' : 'error.required',
        );
      continue;
    }
    const s = String(v).trim();
    switch (field.type) {
      case 'number':
      case 'money': {
        const n = toNumber(v);
        if (!Number.isFinite(n)) {
          fail(field, 'error.number');
        } else if (field.type === 'money' && n <= 0) {
          fail(field, 'error.positive');
        } else if (field.min !== undefined && n < field.min) {
          fail(field, 'error.min', { min: field.min });
        } else if (field.max !== undefined && n > field.max) {
          fail(field, 'error.max', { max: field.max });
        }
        break;
      }
      case 'date':
        if (!isValidDate(s)) fail(field, 'error.date');
        break;
      case 'email':
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(field, 'error.email');
        break;
      case 'select': {
        const options =
          field.options ??
          (field.optionsFrom ? allowed[field.optionsFrom] : undefined);
        if (options && !options.includes(s)) fail(field, 'error.option');
        break;
      }
    }
    if (errors[field.name]) continue;
    if (field.maxLength !== undefined && s.length > field.maxLength) {
      fail(field, 'error.maxLength', { max: field.maxLength });
    } else if (field.pattern && !new RegExp(field.pattern).test(s)) {
      fail(field, 'error.pattern');
    }
  }
  return errors;
}

/** The starting values of a form. */
export const initialValues = (def: {
  fields: readonly { name: string; value?: string | null }[];
}): FormValues =>
  Object.fromEntries(def.fields.map((f) => [f.name, f.value ?? '']));

/**
 * The values as a mutation input: trimmed, numbers as numbers, empty and
 * hidden fields left out.
 */
export function formInput(
  def: FormDef,
  values: FormValues,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of def.fields) {
    if (!isVisible(field, values)) continue;
    const v = values[field.name];
    if (field.type === 'checkbox') {
      out[field.name] = !!v;
      continue;
    }
    if (blank(v)) continue;
    out[field.name] =
      field.type === 'number' || field.type === 'money'
        ? toNumber(v)
        : String(v).trim();
  }
  return out;
}

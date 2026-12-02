import { Boom } from '@gapi/core';
import { Lang, message, MessageKey, Problem } from '@starter/shared';
import { Observable, throwError } from 'rxjs';

type Kind =
  'badRequest' | 'forbidden' | 'notFound' | 'conflict' | 'unauthorized';

/**
 * A refusal in the caller's language. The text comes from the shared
 * dictionary (`@starter/shared` messages), so the API, the e-mails and the
 * frontend say the same thing in Bulgarian and English.
 */
export const refusal = (
  lang: Lang,
  key: MessageKey,
  params?: Record<string, string | number>,
  kind: Kind = 'badRequest',
) => Boom[kind](message(lang, key, params));

/** `{thing} was not found` for one of the `thing.*` keys. */
export const notFound = (lang: Lang, thing: MessageKey) =>
  refusal(lang, 'error.not-found', { thing: message(lang, thing) }, 'notFound');

/** The refusal of a shared rule (`validateForm`...), as a failed stream. */
export const refuse = <T = never>(
  lang: Lang,
  problem: Problem,
): Observable<T> =>
  throwError(() => refusal(lang, problem.key, problem.params));

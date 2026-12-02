/** A GraphQL / network error as the sentence the API wrote for the user. */
export const messageOf = (e: unknown, fallback = ''): string => {
  const error = e as {
    graphQLErrors?: { message: string }[];
    networkError?: { result?: { errors?: { message: string }[] } };
    message?: string;
  };
  return (
    error?.graphQLErrors?.[0]?.message ??
    error?.networkError?.result?.errors?.[0]?.message ??
    error?.message?.replace(/^GraphQL error:\s*/, '') ??
    fallback
  );
};

/** Same keys, same values (one level deep) - a view model didn't change. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a) as (keyof T)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

// The forms: the engine and the registry (forms.ts) and their texts. This
// file ONLY re-exports - it never imports. A barrel that both imports names
// from a file and `export *`s it can make Parcel's production build lose
// names (a page then reads `undefined`; seen in an app built from this
// starter, 2026-12-05); `scripts/check-bundle-exports.mjs` fails the web
// build if it happens.
export * from './forms';
export * from './texts';

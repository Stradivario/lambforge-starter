// The app's GraphQL access. One folder per domain holds its documents:
// `<domain>/{queries,mutations,fragments}/*.graphql` (collected by
// `npm run introspect`). `ApiProvider` reads and writes them by file name.
export * from './api';
export * from './viewer';

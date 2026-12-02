// The app's GraphQL access. One folder per domain of the API holds its
// documents: `<domain>/{queries,mutations,subscriptions,fragments}/*.graphql`
// (collected by `npm run introspect`). `ApiProvider` reads and writes them by
// file name.
export * from './api';

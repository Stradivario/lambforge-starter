# 5. Testing

| Question | Test | Where |
|---|---|---|
| Is this rule / service / reducer right? | Jest unit spec | next to the code, `*.spec.ts` |
| Does the API, as shipped, answer correctly and refuse correctly? | Jest e2e against the built bundle | `apps/api/e2e/*.e2e-spec.ts` |
| Does the page do the right thing for the user? | Playwright, GraphQL mocked | `apps/frontend/e2e/*.spec.ts` |

```bash
npm test                 # all unit specs
npm run e2e:api          # builds both API entries, then runs them
npm run e2e:frontend     # starts Parcel if needed
npm run verify           # lint + typecheck + test + e2e:api + changelog check
npx nx test api -- notes.service -t "creates a note"
npx nx e2e frontend -- notes.spec.ts --project=phone
```

## Unit specs

Shared settings: `tools/jest/preset.cjs` (ts-jest, the app's aliases, the
workspace packages mapped to source). The style:

```ts
beforeEach(() => (service = new NotesService(new MemoryNotesRepository())));

it('refuses an invalid note with a message the user can act on', async () => {
  await expect(firstValueFrom(service.create('ada', { title: ' ' })))
    .rejects.toMatchObject({ message: 'A note needs a title.' });
});
```

Real classes over in-memory twins of their boundaries; no mocking library for
our own code; `firstValueFrom` only at the edge; assert outcomes, not calls.

## API e2e

The harness (`e2e/support/api-server.ts`) runs the artifact: `startApi('api')`
and `startApi('subscriptions')` are the two deployed entries,
`startApi('local')` the one-process one. `token-issuer.ts` signs real ID
tokens and `subscription-client.ts` opens real WebSockets, so auth and
subscriptions are tested as a browser would use them. Because it is
the real server, these specs catch what unit specs cannot: a resolver missing
from the permission maps, a type that does not build, a provider that fails
at bootstrap, a header trusted where it must not be.

## Browser e2e

`e2e/support/graphql-mock.ts` is the API for the browser: state in, recorded
calls out. A spec states the world (`makeMockState({ notes, viewer })`),
drives the page through `data-testid` (and `state.push` for events the
server would send), and asserts both what the user sees
and the exact payload sent. Two projects: desktop and phone.

## What must have a test

- Every service method and shared rule: a unit spec.
- Every resolver that needs a role: allowed for its role, refused for a
  guest, and (owner-scoped) invisible to another user - API e2e.
- Every reducer case with a decision in it.
- Every user flow on a page: a browser spec, incl. its failure message.

## CI

`.github/workflows/tests.yml` runs everything on every push and uploads
Playwright traces of failures.

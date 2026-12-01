---
name: plain-lambda-function
description: Build a plain (non-GraphQL) Lambforge lambda as a new app under apps/ - the `export default (context)` handler, LambdaContext, response envelope, CORS, secrets, warm-pod state, auth for public endpoints. USE WHEN adding a webhook receiver, an upload endpoint, a REST endpoint or any handler that is not part of the GraphQL API.
---

# A plain lambda (`apps/<name>`)

The starter ships none; this is the archetype used across Lambforge repos
(`graphql-server-functions/packages/*`). For a schedule add the
`cron-function` skill on top. Platform reference: the `lambforge` skill
(`code.md`, `reference.md`).

## Files

```
apps/<name>/
  lambforge.yaml   function (env: nodejs, file: ./src/main.ts) + environment + options.bundler
  build.sh         cd ${SRC_PKG}; cp -r ${SRC_PKG} ${DEPLOY_PKG}
  package.json     build: npx @gapi/gcli build && cp dist/main.js index.js
  project.json     nx targets (copy apps/gateway)
  src/main.ts      the handler
  src/context.ts   the LambdaContext members you use
  src/*.spec.ts    Jest
```

Runtime image `rxdi/fission-node` (environment `nodejs`), bundler
`outfile: dist/main.js`, `target: node24`.

## The handler (RxJS first, a Promise only at the export)

```ts
import { firstValueFrom, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { LambdaContext } from './context';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export default function (context: LambdaContext) {
  if (context.request.method === 'OPTIONS') {
    return Promise.resolve({ status: 204, headers: CORS });
  }
  return firstValueFrom(
    handle(context).pipe(
      map((body) => ({ status: 200, body, headers: { ...JSON_HEADERS, ...CORS } })),
      catchError((e: Error) =>
        of({ status: 422, body: { error: e.message }, headers: JSON_HEADERS }),
      ),
    ),
  );
}
```

```ts
// src/context.ts - add only what you use
export interface LambdaContext {
  request: {
    path: string;
    method: string;
    query: Record<string, string>;
    body: unknown;
    headers: Record<string, string | string[] | undefined>;
  };
  getSecret<T = Record<string, string>>(name: string): Promise<T>;
  getConfig(name: string): Promise<Record<string, string>>;
}
```

## Rules

- Response envelope: always `{ status, body, headers }`.
- Headers arrive lowercase and may be arrays: normalise before reading.
- Secrets: `await context.getSecret('<name>')` for names listed under
  `secrets:`; never hardcode a credential.
- Warm pods (`minScale: 1`): cache clients (Mongo, SDKs) in module scope,
  lazily. Scale-to-zero (`minScale: 0`): open, use, `finalize` close.
- A PUBLIC lambda is not behind the gateway: it authenticates its caller
  itself (verify the Firebase token like `apps/gateway/src/index.ts`, or a
  provider's webhook signature - which needs the raw body) BEFORE doing work.
- Explain scale / secret choices in `lambforge.yaml` comments: they are the
  operational source of truth.
- Register the app: `TARGETS` in `scripts/deploy-lambdas.mjs`, the deploy
  workflow's path filter, a feature doc.

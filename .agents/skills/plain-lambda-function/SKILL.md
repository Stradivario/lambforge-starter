---
name: plain-lambda-function
description: Build a plain (non-GraphQL) Lambforge lambda as a new app under apps/ - the `export default (context)` handler, LambdaContext, response envelope, CORS, secrets, warm-pod state, auth for public endpoints. USE WHEN adding a webhook receiver, an upload endpoint, a REST endpoint or any handler that is not part of the GraphQL API.
---

# A plain lambda (`apps/<name>`)

The archetype in this repo is `apps/scheduler` (a private plain lambda that
calls the gateway). For a schedule add skill `cron-function` on top.
Platform reference: the `lambforge` skill (`code.md`, `reference.md`).

## Files (copy `apps/scheduler`)

```
apps/<name>/
  lambforge.yaml     function (env: nodejs, file: ./src/main.ts) + environment + options.bundler
  build.sh           copies the built package for the platform builder
  package.json       build: the gcli bundle -> index.js
  project.json       nx targets (build, lint, typecheck, test, deploy)
  eslint.config.mjs, jest.config.cjs, tsconfig*.json
  src/main.ts        the handler
  src/context.ts     the LambdaContext members you use
  src/main.spec.ts   Jest
```

Runtime image `rxdi/fission-node` (environment `nodejs`), bundler
`outfile: index.js`, `target: node24`.

## The handler (RxJS first, a Promise only at the export)

```ts
import { defer, firstValueFrom, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import type { LambdaContext } from './context';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export default function (context: LambdaContext) {
  if (context.request.method === 'OPTIONS') {
    return Promise.resolve({ status: 204, headers: CORS });
  }
  return firstValueFrom(
    defer(() => context.getSecret<Settings>('environment')).pipe(
      switchMap((settings) => handle(context, settings)),   // an Observable
      map((body) => ({ status: 200, body, headers: { ...JSON_HEADERS, ...CORS } })),
      catchError((e: Error) =>
        of({ status: 422, body: { error: e.message }, headers: JSON_HEADERS }),
      ),
    ),
  );
}
```

`src/context.ts` (add only what you use; `apps/scheduler/src/context.ts`):

```ts
export interface LambdaContext {
  request: {
    path: string;
    method: string;
    query: Record<string, string>;
    body: unknown;
    headers: Record<string, string | string[] | undefined>;
  };
  getSecret<T = Record<string, string>>(name: string): Promise<T>;
}
```

## Talking to the app

- Through the gateway, like every client: the GraphQL operation + an
  identity the API accepts. A machine identity = the service key
  (`x-service-key` = `SERVICE_KEY` of the secret) -> SYSTEM, whose
  permission map (`packages/server/src/auth/permissions/system.ts`, empty
  in the starter) lists exactly what it may call - add its mutations there
  and to `permissions.spec.ts`.
- Inside the project, machine to machine: NATS request / reply to a
  responder in the app that owns the data, no gateway, no key
  (`apps/scheduler` -> `starter.jobs.daily`, skill `cron-function`).
- Never open the API's MongoDB from a second lambda: the API owns its data,
  and its rules (ownership, audit, notifications) would be skipped.

## Rules

- Response envelope: always `{ status, body, headers }`.
- Headers arrive lowercase and may be arrays: normalise before reading.
- Secrets: `context.getSecret('<name>')` for names listed under `secrets:`
  (the plain runtime does not copy them into `process.env`); never a
  hardcoded credential.
- Warm pods (`minScale: 1`): clients and SDKs in module scope, lazily.
  Scale-to-zero (`minScale: 0`): open, use, close.
- A PUBLIC lambda is not behind the gateway: it authenticates its caller
  itself (verify the Firebase token like `apps/gateway/src/index.ts`, or a
  provider's webhook signature - which needs the raw body) BEFORE doing work.
- Explain scale / secret choices in `lambforge.yaml` comments.
- Register the app: `TARGETS` in `scripts/deploy-lambdas.mjs`, a pick
  line in `.github/workflows/lambforge-deploy.yml`, a feature doc.

## Test

The work is a function of its inputs: export it and pass the boundary in
(`runJobs(settings, fakeConnect)` in `apps/scheduler/src/main.spec.ts`).
By hand after deploy: `npx gcli lambda:test --name <name>`, logs
`npx gcli lambda:log --name <name>`.

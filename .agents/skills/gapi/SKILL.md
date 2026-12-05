---
name: gapi
description: "@gapi/core framework reference — decorators (@Controller/@Query/@Mutation/@Type, guards, interceptors, effects, plugins), CoreModule config, and CLI. USE WHEN you need framework API details beyond this repo's conventions."
license: MIT
compatibility: opencode
---

# @gapi Skill

Framework reference for `@gapi/core`, which powers the GraphQL API here
(the API apps: `apps/account`, `admin`, `todos`, `notifications`, `subscriptions`; locally `apps/api`). For **this repo's** authoring conventions (hand-built types,
controller shape, errors, permissions) use the `add-feature` and
`graphql-conventions` skills; this one is the framework's API surface.

## Overview
**@gapi** is a GraphQL API framework built on Node.js, inspired by Angular's
architecture. It uses TypeScript decorators and @rxdi reactive dependency
injection (see the `rxdi` skill).

## Key Packages
- `@gapi/core` - Main framework with GraphQL, Hapi server, DI
- `@gapi/auth` - Authentication module (JWT, encryption)
- `@gapi/federation` - GraphQL Federation support
- `@gapi/cli` / `@gapi/gcli` - CLI for scaffolding, builds, and lambda deploys

## Core Decorators

| Decorator | Purpose |
|-----------|---------|
| `@Controller()` | Define GraphQL controller class |
| `@Module({ imports, controllers, services, providers, effects, plugins })` | Application module configuration |
| `@Service()` / `@Injectable()` | Singleton dependency injection service |
| `@Query({ ...args })` | GraphQL query definition |
| `@Mutation({ ...args })` | GraphQL mutation definition |
| `@Subscription()` | Real-time subscription handler (unused in this repo — realtime goes via RabbitMQ) |
| `@Type(TypeName)` | Specify return ObjectType (sits above @Query/@Mutation) |
| `@Public()` | Skip authentication |
| `@Scope('ADMIN')` | Role-based access control |
| `@Resolve('fieldName')` | Custom field resolver |
| `@Guard(GuardClass)` | Route protection |
| `@Interceptor(InterceptorClass)` | Request/response transformation |
| `@GapiObjectType()` | Decorator-based GraphQL type definition |

Note: this repo uses **none of** `@Guard`/`@Interceptor`/`@Scope` — auth is
done with `ON_REQUEST_HANDLER` + `RESOLVER_HOOK` providers and a vendored
AccessControl (see the `subgraph-auth` skill). Don't mix the two styles.

## Quick Start

```typescript
import { CoreModule } from '@gapi/core';
import { Controller, Module, Bootstrap } from '@rxdi/core';
import { Query, Type } from '@rxdi/graphql';
import { GraphQLObjectType, GraphQLInt, GraphQLNonNull } from 'graphql';

export const UserType = new GraphQLObjectType({
  name: 'UserType',
  fields: () => ({
    id: { type: GraphQLInt },
  }),
});

@Controller()
export class UserQueriesController {
  @Type(UserType)
  @Query({ id: { type: new GraphQLNonNull(GraphQLInt) } })
  findUser(root, { id }, context) { return { id }; }
}

@Module({
  imports: [CoreModule.forRoot()],
  controllers: [UserQueriesController],
})
export class AppModule {}

Bootstrap(AppModule).subscribe();
```

## Guards (Authorization)

```typescript
@Service()
export class AdminOnlyGuard implements CanActivateResolver {
  canActivate(context, payload, descriptor) {
    return context.type === 'ADMIN';
  }
}
```

## Interceptors (Logging/Transformation)

```typescript
@Service()
export class LoggerInterceptor implements InterceptResolver {
  intercept(chainable$, context, payload, descriptor) {
    return chainable$.pipe(
      tap(() => console.log('After resolver'))
    );
  }
}
```

## Effects (RxJS Side Effects)

```typescript
@Effect()
export class UserEffects {
  @OfType<EffectTypes>(EffectTypes.login)
  findUser(result, payload, context) {
    console.log(result, payload, context);
  }
}

@Module({ effects: [UserEffects] })
export class UserModule {}
```

## Plugins (Hapi)

```typescript
@Plugin()
export class MyHapiPlugin implements PluginInterface {
  async register() {
    this.server.route({
      method: 'GET',
      path: '/test',
      handler: (request, h) => 'Hello'
    });
  }
}

@Module({ plugins: [MyHapiPlugin] })
export class AppModule {}
```

## Configuration

```typescript
CoreModule.forRoot({
  server: { hapi: { port: 9000, host: '0.0.0.0' } },
  graphql: {
    path: '/graphql',
    openBrowser: true,
    writeEffects: true,
    graphiql: true,
    authentication: AuthService
  },
  pubsub: { authentication: AuthService }
})
```

In this repo the config object is the `LambforgeConfig` named export of
`src/config.ts` (the Fission runtime reads that export) — copy an existing
one rather than writing `CoreModule.forRoot` inline.

## GraphQL Federation

```typescript
import { FederationModule } from '@gapi/federation';

Bootstrap(
  FederationModule.forRoot({
    port: 4000,
    serviceList: [
      { name: 'accounts', url: 'http://localhost:9000/graphql' },
      { name: 'products', url: 'http://localhost:9001/graphql' }
    ]
  })
).subscribe();
```

In this repo the gateway is **not** built with `FederationModule` — it's the
`gateway-federation` package driven by `lambforge.yaml` (`federation: true`,
`subgraphs: [...]`); see the `federation-gateway` skill.

## TypeScript Configuration Required

```json
{
  "compilerOptions": {
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true
  }
}
```

(Already set in the root `tsconfig.json` here.)

## Testing

```typescript
const authService = Container.get(AuthPrivateService);
const token = authService.signJWTtoken({ email: 'test@test.com' });
expect(token).toBeTruthy();

// E2E test
testUtil.sendRequest<IQuery>({
  query: `query findUser($id: Int!) { findUser(id: $id) { id } }`,
  variables: { id: 1 }
}).pipe(map(res => res.data.findUser)).subscribe(res => {
  expect(res.id).toBe(1);
});
```

This repo's sanctioned test patterns are in the `testing-functions` skill
(node:test e2e against `dist/main.js`, or jest with hand-rolled fakes).

## GraphQL Client Access (local dev)
- GraphiQL: `http://localhost:9000/graphiql`
- Altair: `http://localhost:9000/altair`

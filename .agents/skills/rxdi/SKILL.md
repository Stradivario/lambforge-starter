---
name: rxdi
description: "@rxdi reactive dependency-injection reference — @Injectable/@Inject, Container API, providers, InjectionToken, forRoot/lazy factories. USE WHEN wiring providers or DI in the @gapi packages."
license: MIT
compatibility: opencode
---

# @rxdi Skill

DI framework reference for `@rxdi/core`, which underpins `@gapi/core` (the
API) and the frontend's modules and services. This repo uses
`InjectionToken` + `lazy: true` async factories for connections
(`packages/server/src/database` — see `data-access`) and `Container.get(...)`
only in bootstrap code and permission validators (see `auth-permissions`).
Frontend components and effects inject with `@Inject(X) private x!: X`.

## Key Packages (backend-relevant)

| Package | Purpose |
|---------|---------|
| `@rxdi/core` | Reactive dependency injection with lifecycle hooks |
| `@rxdi/graphql` | GraphQL server module for Hapi (@Query/@Mutation/@Type) |
| `@rxdi/hapi` | HTTP server with routes and plugins |

## Core Decorators

| Decorator | Purpose |
|-----------|---------|
| `@Module({ imports, controllers, services, providers, effects, plugins })` | Define a module with all dependencies |
| `@Controller()` | Define controller class |
| `@Service()` / `@Injectable()` | Mark class as injectable singleton |
| `@Plugin()` | Register Hapi server plugins |
| `@Effect()` | RxJS-based side effects |
| `@Inject()` | Inject dependencies into constructor/properties |

## Bootstrap & Container API

```typescript
import { Bootstrap, Container, setup } from '@rxdi/core';

// Bootstrap application
Bootstrap(AppModule).subscribe();

// Container API for manual DI
Container.set(key, value);
Container.get<T>(key);
Container.has(key);
Container.getMany(key);
Container.remove(key);
Container.reset();
```

`Container.get` is how code outside the DI graph reaches services — e.g. the
permission validators (`permissions/user.ts`:
`Container.get(WorkspaceService).isMemberOrProjectOwner(...)`).

## Module Definition

```typescript
@Module({
  imports: [CoreModule.forRoot()],
  controllers: [UserController],
  services: [UserService],
  providers: [
    { provide: SomeToken, useValue: something },
    { provide: SomeToken, useFactory: () => new Instance(), lazy: true }
  ],
  effects: [UserEffects],
  plugins: [MyHapiPlugin]
})
export class AppModule {}
```

## Dependency Injection Patterns

```typescript
// Value injection
@Inject('UserId') private userId: { id: number }

// Token injection
@Inject(UserIdToken) private userId: UserId

// Circular dependency resolution
@Inject(() => UserService) private userService: UserService

// Factory with lazy evaluation
{
  provide: MY_CONFIG,
  lazy: true,
  useFactory: () => of({ text: 'Hello' })
}
```

`lazy: true` + an async `useFactory` is this repo's standard for connections
(`DatabaseModule.forRoot` in `packages/server/src/database/database.module.ts`):
`Bootstrap()` awaits the factory before controllers and services start, so a
failed connection stops the app instead of leaving a "Ready" but broken pod.
A provider whose `deps` include a lazy provider must be `lazy: true` too
(`'x' is a lazy provider (lazy: true): a provider that depends on it must be
lazy too` at startup otherwise — see `packages/server/src/database/database.module.ts`).

## InjectionToken

```typescript
import { InjectionToken } from '@rxdi/core';

export const UserId = new InjectionToken<number>('UserId');

@Injectable()
class UserService {
  constructor(@Inject(UserId) public userId: number) {}
}
```

Repo idiom: pair the token with a type alias so injection sites stay terse —
`export const Database = new InjectionToken<MongoClient>('mongodb-connection-token');
export type Database = MongoClient;` then
`constructor(@Inject(Database) private mongo: Database)`.

## ForRoot Pattern (Library Configuration)

```typescript
static forRoot(config: Config) {
  return {
    module: MyModule,
    providers: [
      { provide: ConfigToken, useValue: config }
    ]
  };
}
```

Used by `SharedModule` / `MongoDbModule` / `S3Module` here — new shared
infrastructure should follow the same `forRoot` shape.

## setup() - Ad-hoc Modules (handy in tests)

```typescript
import { setup } from '@rxdi/core';

const testModule = setup({
  providers: [
    { provide: UserId, useValue: 1234 }
  ]
});

const service = Container.get(testModule);
```

## @rxdi/hapi HTTP Server

```typescript
import { HapiServer } from '@rxdi/hapi';

@Plugin()
export class MyPlugin {
  async register(server: HapiServer) {
    server.route({
      method: 'GET',
      path: '/api/users',
      handler: () => [{ id: 1, name: 'John' }]
    });
  }
}
```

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

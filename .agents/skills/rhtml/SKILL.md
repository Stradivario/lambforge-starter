---
name: rhtml
description: "@rhtml / @rxdi/lit-html reference - web components, the data-driven Component({ State, Render, Providers }) decorator, Reader actions, operators, hooks, decorators. USE WHEN you need framework API details for a frontend component beyond this repo's conventions (those are in the frontend-screen skill)."
---

# @rhtml Skill

## Overview
**@rhtml** (Reactive HTML) is a modern web components framework providing type-safe templates, true encapsulation via Web Components standards, scoped styles, and fine-grained reactivity. Built on `@rxdi/lit-html`.

## Installation

```bash
npm install @rxdi/lit-html @rhtml/modifiers
```

## Key Packages

| Package | Purpose |
|---------|---------|
| `@rhtml/di` | IOC container for dependency injection |
| `@rhtml/component` | Main reactive component decorator |
| `@rhtml/components` | Declarative monadic web components |
| `@rhtml/operators` | `for`, `if`, `let` operators |
| `@rhtml/hooks` | React-like hooks system |
| `@rhtml/graphql` | GraphQL integration |
| `@rhtml/modifiers` | Layout modifiers (FlexLayout) |
| `@rhtml/decorators` | Host listener, host binding decorators |

## Type-Safe Component

```typescript
import { Component, html, LitElement, property } from '@rxdi/lit-html';

@Component({
  selector: 'hello-world',
  template(this: HelloWorld) {
    return html`<div>Hello, ${this.name}!</div>`;
  }
})
export class HelloWorld extends LitElement {
  @property() name: string = 'World';
}
```

## Reactive Properties

```typescript
@property({ type: Number, reflect: true, attribute: 'user-age' })
age: number = 0;

// String property
@property({ type: String })
title: string = 'Default';

// Boolean property
@property({ type: Boolean })
active: boolean = false;
```

## Lifecycle Hooks

```typescript
class MyComponent extends LitElement {
  async OnInit() {
    // Called after construction
  }

  async OnDestroy() {
    // Called before destruction
  }
}
```

## Monadic Components

Use `<r-part>`, `<r-state>`, `<r-render>` for declarative composition:

```typescript
@Component({
  selector: 'my-component',
  template(this: MyComponent) {
    return html`
      <r-part>
        <r-state .init="${() => ({ count: 0 })}"></r-state>
        <r-render .state="${({ count }) => html`<div>${count}</div>`}"></r-render>
      </r-part>
    `;
  }
})
```

## Operators

### r-if (Conditional Rendering)

```html
<r-if .exp="${() => condition}">
  <div>Content shown when true</div>
</r-if>
```

### r-for (List Rendering)

```html
<r-for .of="${() => items}" .as="${(item) => item.id}">
  <div>${item.name}</div>
</r-for>
```

### r-let (Template Composition)

```html
<r-let .item="${() => data}" .as="${(item) => html`<div>${item}</div>`}">
</r-let>
```

## FlexLayout Modifiers

```typescript
import { FlexLayout } from '@rhtml/modifiers';

@Component({
  modifiers: [...FlexLayout],
  template() {
    return html`
      <div fxLayout="row" fxLayoutAlign="space-between center">
        <div fxFlex="1 1 auto">Flexible</div>
      </div>
    `;
  }
})
```

### FlexLayout Properties

| Property | Values | Description |
|----------|--------|-------------|
| fxLayout | `row`, `column` | Flex direction |
| fxLayoutAlign | `start`, `center`, `end`, `space-between`, `space-around` | Main axis alignment |
| fxLayoutAlign | `start center`, `end center`, etc. | Combination alignment |
| fxFlex | `1 1 auto`, `0 0 auto`, `1 1 100px` | Flex sizing |
| fxLayoutGap | `10px`, `1rem` | Gap between items |

## Custom Attributes (Modifiers)

```typescript
import { Attribute } from '@rhtml/modifiers';

@Modifier({ selector: 'background' })
export class BackgroundColor extends Attribute {
  OnInit() {
    this.element.style.backgroundColor = this.value;
  }
}
```

## Host Listeners & Bindings

```typescript
import { HostListener, HostBinding } from '@rhtml/decorators';

class MyComponent extends LitElement {
  @HostListener('click')
  handleClick() {
    console.log('Clicked!');
  }

  @HostBinding('class.active')
  isActive: boolean = true;

  @HostListener('window:resize')
  handleResize() {
    console.log('Window resized');
  }
}
```

## Dependency Injection (@rhtml/di)

```typescript
import { Inject, Injectable, InjectionToken, Module, Bootstrap } from '@rhtml/di';

// Create token
const UserId = new InjectionToken<number>('UserId');

// Injectable service
@Injectable()
class UserService {
  constructor(@Inject(UserId) public userId: number) {}
}

// Module with providers
@Module({
  providers: [
    UserService,
    { provide: UserId, useValue: 1234 }
  ],
  bootstrap: [AppComponent]
})
export class AppModule {}

Bootstrap(AppModule).subscribe();
```

## GraphQL Integration (@rhtml/graphql)

```typescript
import '@rhtml/graphql';

// Configure endpoint
setConfig({
  endpoint: 'http://localhost:9000/graphql',
  headers: { authorization: 'Bearer token' }
});

// Query/Mutation component
@Component({
  template() {
    return html`
      <r-part>
        <r-fetch
          .query="${`{ continents { name } }`}"
          .subscribe="${(data) => this.handleData(data)}"
        ></r-fetch>
        <r-render .state="${({ data }) => html`...`}"></r-render>
      </r-part>
    `;
  }
})
```

### r-fetch attributes

| Attribute | Type | Description |
|-----------|------|-------------|
| `.query` | string | GraphQL query or mutation |
| `.variables` | object | Query variables |
| `.subscribe` | function | Callback for data |
| `.cache` | boolean | Enable caching |

### r-render

```typescript
<r-render .state="${({ data, loading, error }) => html`...`}"></r-render>
```

## Service Components

Self-destructing components for API calls:

```typescript
@Component({
  selector: 'user-loader'
})
export class UserLoader extends ServiceComponent {
  async OnInit() {
    const data = await this.httpGet('/api/users');
    this.setState({ users: data });
    // Component auto-destroys after task completes
  }
}
```

## Hooks (@rhtml/hooks)

```typescript
import { useState, useEffect } from '@rhtml/hooks';

class MyComponent extends LitElement {
  @State() count = useState(0);

  @Effect()
  effect() {
    console.log('Count changed:', this.count);
  }
}
```

## Redux Integration

```typescript
import { ReduxModule } from '@rhtml/redux';

@Module({
  imports: [ReduxModule.forRoot(reducer)],
  bootstrap: [AppComponent]
})
export class AppModule {}

// In component
this.store.dispatch(action);
this.store.select(state => state.value);
```

## Component Hydration

Convert templates to typed web components:

```typescript
import { hydrate } from '@rhtml/core';

hydrate(MyTemplate, MyComponent);
```

## Breakpoints (Responsive Design)

| Breakpoint | Media Query |
|------------|-------------|
| xs | max-width: 599px |
| sm | 600-959px |
| md | 960-1279px |
| lg | 1280-1919px |
| xl | 1920px+ |

## Encapsulation

- Shadow DOM for true style encapsulation
- scoped CSS within components
- No global style leakage

## TypeScript Configuration Required

```json
{
  "compilerOptions": {
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true
  }
}
```
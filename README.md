# Angular-Style Injector

A lightweight dependency injection container for TypeScript. Use Angular-style providers and parent
injectors without installing Angular.

[Quick start](#quick-start) · [Providers](#providers) · [Multi providers](#multi-providers) ·
[Parent injectors](#parent-injectors) · [Lookup options](#lookup-options) · [Errors](#errors) ·
[Tests](#tests)

## Installation

```bash
npm install angular-style-injector
```

For constructor injection, enable both options in `tsconfig.json`. The package entry point loads
`reflect-metadata` automatically.

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

## Quick start

Inject a shared `Cart` into `Checkout`.

```ts
import { Injectable, Injector } from 'angular-style-injector';

@Injectable()
class Cart {
  readonly items: string[] = [];
}

@Injectable()
class Checkout {
  constructor(readonly cart: Cart) {}
}

const injector = Injector.create({ providers: [Cart, Checkout] });

const checkout = injector.get(Checkout);
injector.get(Cart).items.push('Coffee');

console.log(checkout.cart.items); // ['Coffee']
console.log(checkout.cart === injector.get(Cart)); // true
```

`@Injectable()` marks a class for constructor injection. `Injector.create()` registers the classes
listed in `providers`. The first `get(Checkout)` creates both instances and caches them under their
respective tokens.

## Providers

A **token** is the class or `InjectionToken` you pass to `get()`. A **provider** tells the injector
how to supply its value.

| Provider                                             | When to use it                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| [Class](#quick-start)                                | Register `Cart` as shorthand for `{ provide: Cart, useClass: Cart }`. |
| [`useValue`](#values-and-typed-tokens)               | Supply a constant, configuration object, or test double.              |
| [`useClass`](#separate-instances-and-aliases)        | Create a separate instance under another token.                       |
| [`useExisting`](#separate-instances-and-aliases)     | Give an existing provider another name and share its result.          |
| [`useFactory`](#factories-and-explicit-dependencies) | Build a value from an explicit list of dependencies.                  |

### Values and typed tokens

Use `InjectionToken<T>` for primitives and interfaces. TypeScript infers `T` from the token when you
call `get()`. With `useValue`, the injector returns the original object.

```ts
import { InjectionToken, Injector } from 'angular-style-injector';

interface StoreConfig {
  currency: string;
}

const CONFIG = new InjectionToken<StoreConfig>('StoreConfig');
const config = { currency: 'USD' };

const injector = Injector.create({
  providers: [{ provide: CONFIG, useValue: config }],
});

console.log(injector.get(CONFIG).currency); // 'USD'
console.log(injector.get(CONFIG) === config); // true
```

**Reuse the same token object.** Two calls to `new InjectionToken('StoreConfig')` create distinct
tokens. The description appears in error messages.

### Separate instances and aliases

`useClass` gives `GUEST_CART` a separate cached instance. `useExisting` makes `ACTIVE_CART` an alias
for the instance registered under `Cart`.

```ts
import { Injectable, InjectionToken, Injector } from 'angular-style-injector';

@Injectable()
class Cart {}

const GUEST_CART = new InjectionToken<Cart>('GuestCart');
const ACTIVE_CART = new InjectionToken<Cart>('ActiveCart');

const injector = Injector.create({
  providers: [
    Cart,
    { provide: GUEST_CART, useClass: Cart },
    { provide: ACTIVE_CART, useExisting: Cart },
  ],
});

const cart = injector.get(Cart);
console.log(injector.get(GUEST_CART) === cart); // false
console.log(injector.get(ACTIVE_CART) === cart); // true
```

### Factories and explicit dependencies

Constructor injection can infer class dependencies. For parameters like `string` and `number`, use
`useFactory` to specify which tokens supply the arguments.

```ts
import { InjectionToken, Injector } from 'angular-style-injector';

const API_URL = new InjectionToken<string>('ApiUrl');
const TIMEOUT = new InjectionToken<number>('Timeout');

class ApiClient {
  constructor(
    readonly url: string,
    readonly timeout: number,
  ) {}
}

const injector = Injector.create({
  providers: [
    { provide: API_URL, useValue: '/api' },
    { provide: TIMEOUT, useValue: 5000 },
    {
      provide: ApiClient,
      useFactory: (url: string, timeout: number) => new ApiClient(url, timeout),
      deps: [API_URL, TIMEOUT],
    },
  ],
});

const client = injector.get(ApiClient);
console.log(client.url, client.timeout); // '/api' 5000
console.log(injector.get(ApiClient) === client); // true
```

The injector passes values in `deps` order and caches the factory result. Omit `deps` for a factory
with no arguments. Here the factory constructs `ApiClient` directly, so `@Injectable()` is optional.

## Multi providers

Set `multi: true` on every provider for a token to collect their values in registration order. Use
an array type for the token, even with a single provider.

```ts
import { InjectionToken, Injector } from 'angular-style-injector';

const METHODS = new InjectionToken<string[]>('PaymentMethods');

const injector = Injector.create({
  providers: [
    { provide: METHODS, useValue: 'card', multi: true },
    { provide: METHODS, useValue: 'cash', multi: true },
  ],
});

console.log(injector.get(METHODS)); // ['card', 'cash']
```

| Registrations for one token in one injector | Result                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------- |
| All regular (`multi: false` or omitted)     | The last provider wins.                                                 |
| All `multi: true`                           | One cached array with one entry per provider. Array values stay nested. |
| Mixed, in either order                      | `Injector.create()` throws.                                             |

## Parent injectors

A child looks up a token locally, then walks up the parent chain. The first matching injector
creates and caches the result **using its own dependencies**.

```ts
import { InjectionToken, Injector } from 'angular-style-injector';

const CURRENCY = new InjectionToken<string>('Currency');
const PRICE = new InjectionToken<string>('Price');

const parent = Injector.create({
  name: 'Store',
  providers: [
    { provide: CURRENCY, useValue: 'USD' },
    { provide: PRICE, useFactory: (currency: string) => `10 ${currency}`, deps: [CURRENCY] },
  ],
});

const child = Injector.create({
  name: 'Checkout',
  parent,
  providers: [{ provide: CURRENCY, useValue: 'EUR' }],
});

console.log(child.get(CURRENCY)); // 'EUR'
console.log(child.get(PRICE)); // '10 USD'
```

The parent owns `PRICE`, so its factory receives `'USD'`. Register the factory in the child to use
`'EUR'`. A child with its own multi providers returns only its local array.

## Lookup options

`get(token, notFoundValue?, options?)` accepts a fallback of the token's type. Pass `undefined` as
the second argument to supply only the options. These calls use the
[parent and child above](#parent-injectors).

| Call                                                          | Result     | Why                            |
| ------------------------------------------------------------- | ---------- | ------------------------------ |
| `child.get(CURRENCY, undefined, { skipSelf: true })`          | `'USD'`    | Starts at the parent.          |
| `child.get(PRICE, undefined, { self: true })`                 | Throws     | Searches only the child.       |
| `child.get(PRICE, 'N/A', { self: true })`                     | `'N/A'`    | Uses the fallback on a miss.   |
| `child.get(PRICE, undefined, { self: true, optional: true })` | `null`     | The local lookup is optional.  |
| `child.get(PRICE, undefined, { optional: true })`             | `'10 USD'` | The parent still participates. |

- If both `self` and `skipSelf` are true, the injector searches only itself.
- For a missing token, `get()` returns the fallback first. Only `undefined` counts as omitted, so
  `0`, `false`, and `''` all work.
- Without a fallback, a missing token throws by default. Set `optional: true` to receive `null`.
- Errors from a registered provider or its dependencies still propagate.

## Errors

Set `name` in `Injector.create()` to identify where a lookup started. An empty `providers: []` logs
a warning and still allows parent lookups.

| Symptom                                            | What to check                                                                          |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `No provider for …`                                | Register the missing dependency and check token identity and lookup options.           |
| `Cannot instantiate class …`                       | Add `@Injectable()` to the class the injector constructs.                              |
| A constructor argument is unexpectedly `undefined` | Check that your build emits decorator metadata. Use a factory for token values.        |
| `Cannot mix multi and regular providers …`         | Use one provider mode per token within each injector.                                  |
| `Circular dependency detected …`                   | Follow the path to the repeated token and remove the dependency that closes the cycle. |

If `Cart` and `Checkout` depend on each other, `get(Cart)` reports the cycle.

```text
Injector Error: Circular dependency detected: Cart -> Checkout -> Cart. Injector: Store
```

## Tests

Run the [test suite](./tests) from the repository root after installing dependencies.

```bash
npm test
```

The command compiles the TypeScript tests and [decorated classes](./tests/fixtures/checkout.ts) with
`tsc`, then runs them with `node:test`. The [constructor tests](./tests/constructor.test.ts) check
both the `design:paramtypes` metadata and the instances passed into constructors.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InjectionToken, Injector, type ProviderConfig } from '..';
import { Cart } from './fixtures/cart';
import { Checkout } from './fixtures/checkout';

const token = new InjectionToken<number | number[]>('Handlers');
const regular = { provide: token, useValue: 1 };
const multi = { provide: token, useValue: 2, multi: true };

const mixedProviders: [string, ProviderConfig[]][] = [
  ['regular then multi', [regular, multi]],
  ['multi then regular', [multi, regular]],
  ['explicit multi: false', [multi, { ...regular, multi: false }]],
];

for (const [order, providers] of mixedProviders) {
  test(`rejects mixed providers at creation (${order})`, () => {
    assert.throws(() => Injector.create({ name: 'Root', providers }), /multi.*Handlers.*Root/i);
  });
}

test('a class shorthand counts as a regular provider', () => {
  class Handler {}
  const providers = [Handler, { provide: Handler, useClass: Handler, multi: true }];
  assert.throws(() => Injector.create({ providers }), /multi.*Handler/i);
});

test('a single multi provider returns an array and keeps array values intact', () => {
  const groups = new InjectionToken<number[][]>('Groups');
  const injector = Injector.create({
    providers: [{ provide: groups, useValue: [1, 2], multi: true }],
  });
  assert.deepEqual(injector.get(groups), [[1, 2]]);
});

test('a separate token with the same description can alias the whole multi array', () => {
  const alias = new InjectionToken<number[]>('Handlers');
  const injector = Injector.create({
    providers: [multi, { provide: alias, useExisting: token }],
  });
  assert.equal(injector.get(alias), injector.get(token));
});

test('multi providers resolve lazily in registration order and share a cached array', () => {
  const handlers = new InjectionToken<(number | Checkout)[]>('Handlers');
  const source = new InjectionToken<number>('Source');
  let calls = 0;
  const injector = Injector.create({
    providers: [
      Cart,
      { provide: handlers, useValue: 2, multi: true },
      { provide: source, useValue: 3 },
      { provide: handlers, useExisting: source, multi: true },
      { provide: handlers, useFactory: () => ++calls, multi: true },
      { provide: handlers, useClass: Checkout, multi: true },
    ],
  });

  assert.equal(calls, 0);
  const values = injector.get(handlers);
  assert.equal(values.length, 4);
  assert.deepEqual(values.slice(0, 3), [2, 3, 1]);
  assert.ok(values[3] instanceof Checkout);
  assert.equal(values[3].cart, injector.get(Cart));
  assert.equal(injector.get(handlers), values);
  assert.equal(calls, 1);
});

test('the last regular provider still wins', () => {
  const injector = Injector.create({
    providers: [regular, { provide: token, useValue: 0, multi: false }],
  });
  assert.equal(injector.get(token), 0);
});

test('the provider mode is local to each injector', () => {
  const parent = Injector.create({ providers: [regular] });
  const child = Injector.create({ parent, providers: [multi] });
  assert.deepEqual(child.get(token), [2]);
  assert.equal(child.get(token, undefined, { skipSelf: true }), 1);
});

test('a child with multi providers keeps its own array and leaves the parent array intact', () => {
  const parent = Injector.create({ providers: [multi] });
  const child = Injector.create({ parent, providers: [{ ...multi, useValue: 3 }] });

  const inherited = child.get(token, undefined, { skipSelf: true });
  assert.deepEqual(child.get(token), [3]);
  assert.deepEqual(inherited, [2]);
  assert.equal(inherited, parent.get(token));
});

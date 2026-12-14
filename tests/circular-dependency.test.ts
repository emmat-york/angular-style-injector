import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InjectionToken, Injector } from '..';
import { Cart } from './fixtures/cart';
import { Checkout } from './fixtures/checkout';

const A = new InjectionToken<number>('A');
const B = new InjectionToken<number>('B');

test('a self-referencing alias fails on lookup, even when optional', () => {
  const injector = Injector.create({ providers: [{ provide: A, useExisting: A }] });

  assert.throws(
    () => injector.get(A, undefined, { optional: true }),
    /Circular dependency.*A -> A/,
  );
});

test('cycles through constructors, factories and aliases include the path and injector name', () => {
  const alias = new InjectionToken<Checkout>('Alias');
  const injector = Injector.create({
    name: 'Root',
    providers: [
      Checkout,
      { provide: Cart, useFactory: (checkout: Checkout) => checkout.cart, deps: [alias] },
      { provide: alias, useExisting: Checkout },
    ],
  });

  assert.throws(
    () => injector.get(Checkout),
    /Circular dependency.*Checkout -> Cart -> Alias -> Checkout.*Root/,
  );
  assert.throws(
    () => injector.get(alias),
    /Circular dependency.*Alias -> Checkout -> Cart -> Alias.*Root/,
  );
});

test('a cycle in a multi provider never returns a partial array', () => {
  const items = new InjectionToken<number[]>('Items');
  const injector = Injector.create({
    providers: [
      { provide: items, useValue: 1, multi: true },
      { provide: items, useExisting: B, multi: true },
      { provide: B, useFactory: (values: number[]) => values.length, deps: [items] },
    ],
  });

  assert.throws(() => injector.get(items), /Circular dependency.*Items -> B -> Items/);
  assert.throws(() => injector.get(items), /Circular dependency.*Items -> B -> Items/);
});

test('completed dependencies are excluded from the active path', () => {
  const shared = new InjectionToken<number>('Shared');
  const injector = Injector.create({
    providers: [
      { provide: shared, useValue: 1 },
      { provide: A, useFactory: () => 0, deps: [shared, B] },
      { provide: B, useFactory: () => 0, deps: [shared, A] },
    ],
  });

  assert.throws(() => injector.get(A), /Circular dependency.*A -> B -> A/);
});

test('a factory that calls get() recursively can be retried after the cycle is removed', () => {
  let recursive = true;
  const injector = Injector.create({
    providers: [{ provide: A, useFactory: () => (recursive ? injector.get(A) : 42) }],
  });

  assert.throws(() => injector.get(A), /Circular dependency.*A -> A/);
  recursive = false;
  assert.equal(injector.get(A), 42);
});

test('a nested factory failure propagates unchanged and allows the entire chain to retry', () => {
  const failure = new Error('Temporary failure');
  let calls = 0;
  const injector = Injector.create({
    providers: [
      { provide: A, useExisting: B },
      {
        provide: B,
        useFactory: () => {
          if (++calls === 1) throw failure;
          return 42;
        },
      },
    ],
  });

  assert.throws(
    () => injector.get(A),
    error => error === failure,
  );
  assert.equal(injector.get(A), 42);
  assert.equal(injector.get(B), 42);
  assert.equal(calls, 2);
});

test('resolving the same token in a parent injector is not a cycle', () => {
  const parent = Injector.create({ providers: [{ provide: A, useValue: 1 }] });
  const child = Injector.create({
    parent,
    providers: [{ provide: A, useFactory: () => child.get(A, undefined, { skipSelf: true }) + 1 }],
  });

  assert.equal(child.get(A), 2);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InjectionToken, Injector } from '..';
import { Cart } from './fixtures/cart';
import { Checkout } from './fixtures/checkout';

const currency = new InjectionToken<string>('Currency');
const missing = new InjectionToken<string | number | boolean>('Missing');

test('a provider resolves its own constructor dependencies in the injector that owns it', () => {
  const parent = Injector.create({ providers: [Cart, Checkout] });
  const child = Injector.create({ parent, providers: [Cart] });

  const checkout = child.get(Checkout);
  assert.equal(checkout, parent.get(Checkout));
  assert.equal(checkout.cart, parent.get(Cart));
  assert.notEqual(checkout.cart, child.get(Cart));
});

test('self limits the requested token but its constructor can still use the parent', () => {
  const parent = Injector.create({ providers: [Cart] });
  const child = Injector.create({ parent, providers: [Checkout] });

  const checkout = child.get(Checkout, undefined, { self: true });
  assert.equal(checkout.cart, parent.get(Cart));
  assert.throws(() => child.get(Cart, undefined, { self: true }), /No provider for Cart/);
  assert.equal(child.get(Cart, undefined, { self: true, optional: true }), null);
});

test('skipSelf bypasses a cached local value and continues through all ancestors', () => {
  const root = Injector.create({ providers: [{ provide: currency, useValue: 'USD' }] });
  const parent = Injector.create({ parent: root, providers: [Cart] });
  const child = Injector.create({
    parent,
    providers: [{ provide: currency, useValue: 'EUR' }],
  });

  assert.equal(child.get(currency), 'EUR');
  assert.equal(child.get(currency, undefined, { skipSelf: true }), 'USD');
  assert.equal(child.get(currency, undefined, { self: true, skipSelf: true }), 'EUR');
  assert.equal(root.get(currency, 'fallback', { skipSelf: true }), 'fallback');
});

test('missing tokens preserve the original injector name and fallback through parent lookups', () => {
  const parent = Injector.create({ name: 'Root', providers: [Cart] });
  const child = Injector.create({ name: 'Child', parent, providers: [Checkout] });

  assert.throws(() => child.get(missing, undefined), /No provider for Missing.*Injector: Child/);
  assert.equal(child.get(missing, undefined, { optional: true }), null);
  assert.equal(child.get(missing, 'default'), 'default');
  for (const fallback of [0, false, '']) {
    assert.equal(child.get(missing, fallback, { optional: true }), fallback);
  }
  assert.equal(child.get(Cart, new Cart(), { optional: true }), parent.get(Cart));
});

test('an empty provider list warns but still allows parent lookups', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const parent = Injector.create({ providers: [Cart] });
  const child = Injector.create({ name: 'Empty', parent, providers: [] });

  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /without any providers.*Empty/);
  assert.equal(child.get(Cart), parent.get(Cart));
});

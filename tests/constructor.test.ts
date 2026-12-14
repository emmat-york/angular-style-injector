import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InjectionToken, Injector } from '..';
import { Cart } from './fixtures/cart';
import { Checkout, OrderService } from './fixtures/checkout';

test('TypeScript emits the actual constructor tokens in parameter order', () => {
  assert.deepEqual(Reflect.getMetadata('design:paramtypes', Checkout), [Cart]);
  assert.deepEqual(Reflect.getMetadata('design:paramtypes', OrderService), [Checkout, Cart]);
});

test('a class imported from another module is injected into the constructor', () => {
  const injector = Injector.create({ providers: [Checkout, Cart] });
  const checkout = injector.get(Checkout);

  assert.ok(checkout instanceof Checkout);
  assert.ok(checkout.cart instanceof Cart);
  assert.equal(checkout.cart, injector.get(Cart));
  assert.equal(injector.get(Checkout), checkout);
});

test('nested constructors share the same dependency regardless of registration order', () => {
  const injector = Injector.create({ providers: [OrderService, Cart, Checkout] });
  const service = injector.get(OrderService);

  assert.equal(service.checkout, injector.get(Checkout));
  assert.equal(service.cart, injector.get(Cart));
  assert.equal(service.checkout.cart, service.cart);
});

test('useClass creates its own instance, while useExisting shares the original', () => {
  const guest = new InjectionToken<Checkout>('GuestCheckout');
  const active = new InjectionToken<Checkout>('ActiveCheckout');
  const cart = { items: ['Coffee'] };
  const injector = Injector.create({
    providers: [
      { provide: Cart, useValue: cart },
      Checkout,
      { provide: guest, useClass: Checkout },
      { provide: active, useExisting: Checkout },
    ],
  });

  const checkout = injector.get(Checkout);
  const guestCheckout = injector.get(guest);
  assert.ok(guestCheckout instanceof Checkout);
  assert.notEqual(guestCheckout, checkout);
  assert.equal(injector.get(guest), guestCheckout);
  assert.equal(injector.get(active), checkout);
  assert.equal(guestCheckout.cart, cart);
  assert.equal(checkout.cart, cart);
});

test('independent injectors do not share class instances', () => {
  const providers = [Checkout, Cart];
  const first = Injector.create({ providers });
  const second = Injector.create({ providers });

  assert.notEqual(first.get(Checkout).cart, second.get(Checkout).cart);
});

test('an optional lookup still reports a missing constructor dependency', () => {
  const injector = Injector.create({ name: 'Store', providers: [Checkout] });

  assert.throws(
    () => injector.get(Checkout, undefined, { optional: true }),
    /No provider for Cart.*Injector: Store/,
  );
});

test('an undecorated class fails only when the injector tries to construct it', () => {
  class Undecorated {}
  const injector = Injector.create({ providers: [Undecorated] });

  assert.throws(
    () => injector.get(Undecorated),
    /Cannot instantiate class Undecorated.*@Injectable/,
  );
});

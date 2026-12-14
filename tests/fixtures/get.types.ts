import type { InjectionToken, Injector } from '../..';
import { Cart } from './cart';

// Compiled by tsc during npm test. Each expected error must still be rejected in strict mode.
export function checkGetTypes(injector: Injector, price: InjectionToken<number>) {
  const cart = injector.get(Cart);
  const amount = injector.get(price);
  const optional = injector.get(price, undefined, { optional: true });

  cart satisfies Cart;
  amount satisfies number;
  optional satisfies number | null;
  injector.get(price, 0) satisfies number;

  // @ts-expect-error A class token returns an instance, not the constructor.
  cart satisfies typeof Cart;
  // @ts-expect-error The injection token carries the result type.
  amount satisfies string;
  // @ts-expect-error An optional lookup can return null.
  optional satisfies number;
  // @ts-expect-error The fallback must match the token type.
  injector.get(price, 'free');
}

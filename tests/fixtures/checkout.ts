import { Injectable } from '../..';
import { Cart } from './cart';

@Injectable()
export class Checkout {
  constructor(readonly cart: Cart) {}
}

@Injectable()
export class OrderService {
  constructor(
    readonly checkout: Checkout,
    readonly cart: Cart,
  ) {}
}

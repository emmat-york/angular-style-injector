import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InjectionToken, Injector } from '..';

test('token identity is independent of the description and useValue preserves references', () => {
  const primary = new InjectionToken<{ timeout: number }>('Config');
  const secondary = new InjectionToken<string>('Config');
  const config = { timeout: 5000 };
  const injector = Injector.create({
    providers: [
      { provide: primary, useValue: config },
      { provide: secondary, useValue: 'secondary' },
    ],
  });

  assert.equal(injector.get(primary), config);
  assert.equal(injector.get(secondary), 'secondary');
  assert.throws(() => injector.get(new InjectionToken('Config')), /No provider for Config/);
});

for (const value of [false, 0, '', null, undefined]) {
  test(`useValue preserves ${JSON.stringify(value)} even with a fallback`, () => {
    const token = new InjectionToken<typeof value | 'fallback'>('Value');
    const injector = Injector.create({ providers: [{ provide: token, useValue: value }] });

    assert.equal(injector.get(token, 'fallback'), value);
    assert.equal(injector.get(token, undefined, { optional: true }), value);
  });
}

test('a factory receives dependencies in declared order and runs once on demand', () => {
  const url = new InjectionToken<string>('Url');
  const timeout = new InjectionToken<number>('Timeout');
  const client = new InjectionToken<{ url: string; timeout: number }>('Client');
  let calls = 0;
  const injector = Injector.create({
    providers: [
      { provide: timeout, useValue: 5000 },
      { provide: url, useValue: '/api' },
      {
        provide: client,
        deps: [url, timeout],
        useFactory: (url: string, timeout: number) => {
          calls++;
          return { url, timeout };
        },
      },
    ],
  });

  assert.equal(calls, 0);
  const instance = injector.get(client);
  assert.deepEqual(instance, { url: '/api', timeout: 5000 });
  assert.equal(injector.get(client), instance);
  assert.equal(calls, 1);
});

test('a factory without deps receives no arguments and caches even undefined', () => {
  const token = new InjectionToken<string | undefined>('Value');
  const calls: unknown[][] = [];
  const injector = Injector.create({
    providers: [
      {
        provide: token,
        useFactory: (...args: unknown[]) => {
          calls.push(args);
        },
      },
    ],
  });

  assert.equal(injector.get(token, 'fallback'), undefined);
  assert.equal(injector.get(token, 'fallback'), undefined);
  assert.deepEqual(calls, [[]]);
});

test('a missing factory dependency prevents execution even with a fallback', () => {
  const client = new InjectionToken<string>('Client');
  const url = new InjectionToken<string>('Url');
  const injector = Injector.create({
    providers: [{ provide: client, deps: [url], useFactory: () => assert.fail('Unexpected call') }],
  });

  assert.throws(() => injector.get(client, 'fallback'), /No provider for Url/);
});

test('aliases can reference other aliases and resolve the final provider once', () => {
  const first = new InjectionToken<object>('First');
  const second = new InjectionToken<object>('Second');
  const target = new InjectionToken<object>('Target');
  const injector = Injector.create({
    providers: [
      { provide: first, useExisting: second },
      { provide: second, useExisting: target },
      { provide: target, useFactory: () => ({}) },
    ],
  });

  assert.equal(injector.get(first), injector.get(target));
  assert.equal(injector.get(second), injector.get(target));
});

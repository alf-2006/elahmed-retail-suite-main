import { afterEach, beforeEach } from 'vitest';

/** jsdom has no Web Locks implementation. Only provide the uncontended case
 * to single-checkout component tests; it is not concurrency/desktop evidence. */
export function withUncontendedCheckoutLock() {
  let previous: PropertyDescriptor | undefined;
  beforeEach(() => {
    previous = Object.getOwnPropertyDescriptor(navigator, 'locks');
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: async (name: string, { mode }: { mode: string }, callback: (lock: { name: string; mode: string }) => unknown) => {
          if (mode !== 'exclusive') throw new Error('Expected exclusive checkout lock');
          return callback({ name, mode });
        },
      },
    });
  });
  afterEach(() => {
    if (previous) Object.defineProperty(navigator, 'locks', previous);
    else Reflect.deleteProperty(navigator, 'locks');
  });
}

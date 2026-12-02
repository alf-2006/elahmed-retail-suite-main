import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserLockUnavailableError,
  withBrowserLock,
} from '@/lib/browserLock';

type FakeLock = { name: string };
type FakeLockManager = {
  request: (
    name: string,
    options: { mode: 'exclusive' },
    callback: (lock: FakeLock | null) => Promise<unknown>,
  ) => Promise<unknown>;
};

const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');

function setLocks(value: FakeLockManager | undefined): void {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value,
  });
}

afterEach(() => {
  if (originalLocks) {
    Object.defineProperty(navigator, 'locks', originalLocks);
  } else {
    const navigatorWithOptionalLocks = navigator as { locks?: unknown };
    delete navigatorWithOptionalLocks.locks;
  }
});

describe('withBrowserLock', () => {
  it('queues a second checkout until the first independent tab releases the lock', async () => {
    let held = false;
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const events: string[] = [];

    const request = vi.fn(async (
      name: string,
      _options: { mode: 'exclusive' },
      callback: (lock: FakeLock | null) => Promise<unknown>,
    ) => {
      while (held) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      held = true;
      try {
        return await callback({ name });
      } finally {
        held = false;
      }
    });
    setLocks({ request });

    const first = withBrowserLock('checkout', async () => {
      events.push('first-enter');
      await firstGate;
      events.push('first-exit');
      return 'first';
    });
    await vi.waitFor(() => expect(events).toEqual(['first-enter']));

    const second = withBrowserLock('checkout', async () => {
      events.push('second-enter');
      return 'second';
    });
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
    expect(events).toEqual(['first-enter']);

    releaseFirst();
    await expect(first).resolves.toBe('first');
    await expect(second).resolves.toBe('second');
    expect(events).toEqual(['first-enter', 'first-exit', 'second-enter']);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('fails closed when Web Locks is unavailable and does not run the checkout callback', async () => {
    setLocks(undefined);
    const callback = vi.fn(async () => 'should-not-run');

    await expect(withBrowserLock('checkout', callback)).rejects.toBeInstanceOf(BrowserLockUnavailableError);
    expect(callback).not.toHaveBeenCalled();
  });

  it('fails closed when the browser declines to grant a requested lock', async () => {
    const request = vi.fn(async (
      _name: string,
      _options: { mode: 'exclusive' },
      callback: (lock: FakeLock | null) => Promise<unknown>,
    ) => callback(null));
    setLocks({ request });
    const callback = vi.fn(async () => 'should-not-run');

    await expect(withBrowserLock('checkout', callback)).rejects.toBeInstanceOf(BrowserLockUnavailableError);
    expect(callback).not.toHaveBeenCalled();
  });
});

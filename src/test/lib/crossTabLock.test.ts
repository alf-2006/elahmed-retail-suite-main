import { describe, it, expect } from 'vitest';
import { LockBusyError, tryAcquireLock, withLock, withLockAsync } from '@/lib/crossTabLock';

function memoryStorage() {
    const data = new Map<string, string>();
    return {
        data,
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => { data.set(key, value); },
        removeItem: (key: string) => { data.delete(key); },
    };
}

describe('tryAcquireLock', () => {
    it('acquires a free lock and releases it', () => {
        const storage = memoryStorage();
        const release = tryAcquireLock('lock:a', { storage, now: () => 1000 });
        expect(release).toBeTypeOf('function');
        expect(storage.data.size).toBe(1);
        release?.();
        expect(storage.data.size).toBe(0);
    });

    it('refuses a second acquisition while held', () => {
        const storage = memoryStorage();
        const release = tryAcquireLock('lock:a', { storage, now: () => 1000, ttlMs: 5000 });
        expect(tryAcquireLock('lock:a', { storage, now: () => 1001 })).toBeNull();
        release?.();
        expect(tryAcquireLock('lock:a', { storage, now: () => 1001 })).toBeTypeOf('function');
    });

    it('takes over an expired lock', () => {
        const storage = memoryStorage();
        tryAcquireLock('lock:a', { storage, now: () => 1000, ttlMs: 100 });
        expect(tryAcquireLock('lock:a', { storage, now: () => 1200 })).toBeTypeOf('function');
    });

    it('does not release a lock taken over by another holder', () => {
        const storage = memoryStorage();
        const first = tryAcquireLock('lock:a', { storage, now: () => 1000, ttlMs: 100 });
        const second = tryAcquireLock('lock:a', { storage, now: () => 1200, ttlMs: 1000 });
        first?.();
        expect(storage.data.size).toBe(1);
        second?.();
        expect(storage.data.size).toBe(0);
    });

    it('ignores corrupted lock records', () => {
        const storage = memoryStorage();
        storage.setItem('lock:a', '{not json');
        expect(tryAcquireLock('lock:a', { storage, now: () => 1000 })).toBeTypeOf('function');
    });

    it('works without storage', () => {
        const release = tryAcquireLock('lock:a', { storage: null });
        expect(release).toBeTypeOf('function');
        release?.();
    });
});

describe('withLock', () => {
    it('runs the function and releases afterwards', () => {
        const storage = memoryStorage();
        const result = withLock('lock:b', () => 42, { storage, now: () => 1000 });
        expect(result).toBe(42);
        expect(storage.data.size).toBe(0);
    });

    it('releases even when the function throws', () => {
        const storage = memoryStorage();
        expect(() => withLock('lock:b', () => { throw new Error('boom'); }, { storage, now: () => 1000 })).toThrow('boom');
        expect(storage.data.size).toBe(0);
    });

    it('throws an Arabic LockBusyError when busy', () => {
        const storage = memoryStorage();
        const release = tryAcquireLock('lock:b', { storage, now: () => 1000 });
        expect(() => withLock('lock:b', () => 1, { storage, now: () => 1000 })).toThrow(LockBusyError);
        expect(() => withLock('lock:b', () => 1, { storage, now: () => 1000 })).toThrow('استنى لحظة');
        release?.();
    });
});

describe('withLockAsync', () => {
    it('keeps the lock until the promise settles', async () => {
        const storage = memoryStorage();
        let acquiredDuringRun = false;
        await withLockAsync('lock:c', async () => {
            acquiredDuringRun = tryAcquireLock('lock:c', { storage, now: () => 1000 }) === null;
        }, { storage, now: () => 1000 });
        expect(acquiredDuringRun).toBe(true);
        expect(storage.data.size).toBe(0);
    });

    it('releases when the promise rejects', async () => {
        const storage = memoryStorage();
        await expect(withLockAsync('lock:c', async () => { throw new Error('fail'); }, { storage, now: () => 1000 }))
            .rejects.toThrow('fail');
        expect(storage.data.size).toBe(0);
    });

    it('rejects when the lock is busy', async () => {
        const storage = memoryStorage();
        const release = tryAcquireLock('lock:c', { storage, now: () => 1000 });
        await expect(withLockAsync('lock:c', async () => 1, { storage, now: () => 1000 })).rejects.toBeInstanceOf(LockBusyError);
        release?.();
    });
});

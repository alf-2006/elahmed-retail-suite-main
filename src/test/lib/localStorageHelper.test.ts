// ============================================================
// Unit Tests — LocalStorage Helper
// ============================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getStorageItem, setStorageItem, removeStorageItem } from '@/lib/localStorageHelper';

// jsdom provides localStorage in vitest test environment

beforeEach(() => {
    localStorage.clear();
});

describe('getStorageItem', () => {
    it('should return the fallback when key does not exist', () => {
        expect(getStorageItem('missing-key', [])).toEqual([]);
        expect(getStorageItem('missing-key', 'default')).toBe('default');
        expect(getStorageItem('missing-key', 0)).toBe(0);
    });

    it('should return a stored value', () => {
        localStorage.setItem('test-key', JSON.stringify({ name: 'Ahmed' }));
        expect(getStorageItem('test-key', {})).toEqual({ name: 'Ahmed' });
    });

    it('should return the fallback when stored value is corrupt JSON', () => {
        localStorage.setItem('corrupt-key', 'NOT_VALID_JSON{{{{');
        expect(getStorageItem('corrupt-key', [])).toEqual([]);
    });

    it('should return an array stored value', () => {
        const arr = [1, 2, 3];
        localStorage.setItem('arr-key', JSON.stringify(arr));
        expect(getStorageItem('arr-key', [])).toEqual(arr);
    });

    it('should return a number stored value', () => {
        localStorage.setItem('num-key', JSON.stringify(42));
        expect(getStorageItem('num-key', 0)).toBe(42);
    });

    it('should return a boolean stored value', () => {
        localStorage.setItem('bool-key', JSON.stringify(false));
        expect(getStorageItem('bool-key', true)).toBe(false);
    });

    it('should return null value correctly (not fallback)', () => {
        // null stored as JSON is valid
        localStorage.setItem('null-key', 'null');
        expect(getStorageItem<null | string>('null-key', 'fallback')).toBeNull();
    });
});

describe('setStorageItem', () => {
    it('should store a string value', () => {
        setStorageItem('name', 'Ahmed');
        expect(localStorage.getItem('name')).toBe('"Ahmed"');
    });

    it('should store an array', () => {
        setStorageItem('items', [1, 2, 3]);
        expect(JSON.parse(localStorage.getItem('items')!)).toEqual([1, 2, 3]);
    });

    it('should store an object', () => {
        const obj = { id: '1', name: 'Test' };
        setStorageItem('obj', obj);
        expect(JSON.parse(localStorage.getItem('obj')!)).toEqual(obj);
    });

    it('should overwrite existing value', () => {
        setStorageItem('key', 'first');
        setStorageItem('key', 'second');
        expect(getStorageItem('key', '')).toBe('second');
    });

    it('should store null correctly', () => {
        setStorageItem('nval', null);
        expect(getStorageItem<null | string>('nval', 'fallback')).toBeNull();
    });

    it('should dispatch local-storage event when setting a value', () => {
        const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
        setStorageItem('event-key', 'event-value');
        expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'local-storage' }));
        dispatchSpy.mockRestore();
    });
});

describe('removeStorageItem', () => {
    it('should remove an existing key', () => {
        setStorageItem('remove-me', 'value');
        removeStorageItem('remove-me');
        expect(localStorage.getItem('remove-me')).toBeNull();
    });

    it('should not throw when removing a non-existent key', () => {
        expect(() => removeStorageItem('does-not-exist')).not.toThrow();
    });

    it('should dispatch local-storage event when removing a value', () => {
        setStorageItem('event-remove-key', 'x');
        const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
        removeStorageItem('event-remove-key');
        expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ type: 'local-storage' }));
        dispatchSpy.mockRestore();
    });

    it('should cause getStorageItem to return fallback after removal', () => {
        setStorageItem('temp-key', 'hello');
        removeStorageItem('temp-key');
        expect(getStorageItem('temp-key', 'fallback')).toBe('fallback');
    });
});

describe('setStorageItem failure handling', () => {
    it('throws instead of silently dropping data when storage is full', () => {
        const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
            const err = new Error('QuotaExceeded');
            (err as { name: string }).name = 'QuotaExceededError';
            throw err;
        });
        expect(() => setStorageItem('sales', [1, 2, 3])).toThrow(/ممتلئة/);
        spy.mockRestore();
    });

    it('throws a generic Arabic error for other storage failures', () => {
        const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
            throw new Error('boom');
        });
        expect(() => setStorageItem('x', 1)).toThrow(/تعذر حفظ/);
        spy.mockRestore();
    });
});

describe('getStorageItem corrupt data', () => {
    it('keeps a raw backup of corrupt values instead of discarding them', () => {
        localStorage.setItem('broken', '{not json');
        expect(getStorageItem('broken', null)).toBeNull();
        let backupKey: string | null = null;
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('broken__corrupt_')) backupKey = key;
        }
        expect(backupKey).toBeTruthy();
        expect(localStorage.getItem(backupKey!)).toBe('{not json');
    });
});

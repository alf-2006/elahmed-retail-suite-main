import { beforeEach, describe, expect, it } from 'vitest';
import { restoreBackupData } from '@/data/backupData';
import { STORAGE_KEYS } from '@/config/storageKeys';

const salesKey = STORAGE_KEYS.SALES;
const customersKey = STORAGE_KEYS.CUSTOMERS;

function seed() {
  localStorage.clear();
  localStorage.setItem(salesKey, JSON.stringify([{ id: 's1', total: 100 }]));
  localStorage.setItem(customersKey, JSON.stringify([{ id: 'c1', name: 'عميل' }]));
}

function expectSeedIntact() {
  expect(JSON.parse(localStorage.getItem(salesKey) ?? '[]')).toHaveLength(1);
  expect(JSON.parse(localStorage.getItem(customersKey) ?? '[]')).toHaveLength(1);
}

describe('restoreBackupData safety', () => {
  beforeEach(seed);

  it('rejects a JSON that contains no restorable keys without wiping data', () => {
    expect(restoreBackupData(JSON.stringify({ foo: 'bar' }))).toBe(false);
    expectSeedIntact();
  });

  it('rejects a file with valid keys but non-JSON values without wiping data', () => {
    expect(restoreBackupData(JSON.stringify({ [salesKey]: 'garbage' }))).toBe(false);
    expectSeedIntact();
    expect(restoreBackupData(JSON.stringify({ [STORAGE_KEYS.USERS]: 'not-json', [customersKey]: '[]' }))).toBe(false);
    expectSeedIntact();
  });
  it('rejects core keys whose JSON value is not an array or object', () => {
    expect(restoreBackupData(JSON.stringify({ [customersKey]: '123' }))).toBe(false);
    expect(restoreBackupData(JSON.stringify({ [customersKey]: 'null' }))).toBe(false);
    expectSeedIntact();
  });
  it('still accepts a partial native backup with valid values', () => {
    expect(restoreBackupData(JSON.stringify({ [salesKey]: '[]' }))).toBe(true);
  });
  it('rejects a manifest with an empty object without wiping data', () => {
    expect(restoreBackupData(JSON.stringify({ manifest: { version: '1.0.0' } }))).toBe(false);
    expectSeedIntact();
  });

  it('rejects a manifest whose sections have the wrong shape without wiping data', () => {
    const bad = {
      manifest: { version: '1.0.0' },
      users: 'not-an-array',
      inventory: { MOBILES: 'garbage' },
    };
    expect(restoreBackupData(JSON.stringify(bad))).toBe(false);
    expectSeedIntact();
  });

  it('rejects an unrelated structured JSON without wiping data', () => {
    expect(restoreBackupData(JSON.stringify({ unknownSection: [1, 2, 3] }))).toBe(false);
    expectSeedIntact();
  });

  it('restores a valid manifest backup', () => {
    const backup = {
      manifest: { version: '1.0.0' },
      sales: [{ id: 's2', total: 250 }],
      inventory: { CUSTOMERS: [{ id: 'c2', name: 'عميل جديد' }] },
    };
    expect(restoreBackupData(JSON.stringify(backup))).toBe(true);
    expect(JSON.parse(localStorage.getItem(salesKey) ?? '[]')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(customersKey) ?? '[]')[0].id).toBe('c2');
  });

  it('restores a valid native dump and removes old keys', () => {
    const native = {
      [salesKey]: JSON.stringify([{ id: 's3', total: 50 }]),
    };
    expect(restoreBackupData(JSON.stringify(native))).toBe(true);
    expect(JSON.parse(localStorage.getItem(salesKey) ?? '[]')[0].id).toBe('s3');
    expect(localStorage.getItem(customersKey)).toBeNull();
  });
});

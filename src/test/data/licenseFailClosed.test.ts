import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { getCurrentMachineId, getLicenseRecord, getLicenseState, saveLicenseRecord } from '@/data/licenseData';
import { processSale } from '@/services/saleService';
import { invalidateBatchesCache } from '@/data/batchesData';
import * as batchService from '@/services/batchService';
import type { CartItem } from '@/domain/types';

Object.defineProperty(globalThis, 'localStorage', { value: window.sessionStorage, writable: true });
const now = new Date('2026-12-02T09:00:00Z');
const record = { trialStartedAt: '2026-11-25T09:00:00Z', lastSeenAt: now.toISOString() };
const cart: CartItem[] = [{ product: { id: 'synthetic-product', name: 'Synthetic', model: '', barcode: '', category: 'mobiles', supplier: '', costPrice: 100, sellingPrice: 200, quantity: 2, minimumMarginPct: 0, createdAt: '', updatedAt: '', deletedAt: null }, qty: 1, lineDiscount: 0 }];
function snapshot() {
  return Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).sort().map(k => [k, localStorage.getItem(k)]));
}
function commit() { return processSale(cart, 0, 'cash', 'synthetic-employee', 'Synthetic', undefined, undefined, 200); }
beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete window.electron;
  localStorage.setItem(STORAGE_KEYS.MACHINE_ID, 'synthetic-machine');
  localStorage.setItem(STORAGE_KEYS.LICENSE, JSON.stringify(record));
  localStorage.setItem('gx_invoice_counter_sales', '7');
  localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify([{ id: 'synthetic-batch', productId: 'synthetic-product', quantity: 2, remainingQty: 2, costPrice: 100, salePrice: 200, createdAt: '', updatedAt: '', purchaseDate: '2026-01-01' }]));
  invalidateBatchesCache();
  // Inject only the JavaScript Date dependency; never touch the OS clock.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
});
afterEach(() => { delete window.electron; vi.restoreAllMocks(); vi.useRealTimers(); });

describe('F17 strict license source', () => {
  it.each(['{broken-json', 'null', '[]', '42', '"unreadable-record"', '{"trialStartedAt":"not-a-date"}', '{"lastSeenAt":42}', '{"trialStartedAt":null,"lastSeenAt":"2026-11-01T09:00:00Z"}'])('never replaces unreadable source %s or writes a renewed trial', raw => {
    localStorage.setItem(STORAGE_KEYS.LICENSE, raw);
    const before = snapshot();
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(() => getLicenseState(now)).toThrow();
    expect(writes).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
  });
  it('propagates a browser read failure, with no writes, then reads the original record after recovery', () => {
    const before = snapshot();
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('synthetic unavailable storage'); });
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(() => getLicenseState(now)).toThrow();
    expect(writes).not.toHaveBeenCalled();
    read.mockRestore();
    expect(getLicenseRecord()).toEqual(record);
    expect(snapshot()).toEqual(before);
    expect(getLicenseState(now).status).toBe('trial');
  });
  it('denies an unconfirmed Electron read rather than treating it as first run', () => {
    window.electron = { ipcRenderer: { sendSync: vi.fn(() => null) } } as unknown as NonNullable<Window['electron']>;
    expect(() => getLicenseState(now)).toThrow();
    expect(window.electron.ipcRenderer.sendSync).not.toHaveBeenCalledWith('store-set', expect.anything(), expect.anything());
  });
  it('distinguishes confirmed Electron absence from a failed database read', () => {
    const ipc = vi.fn(() => ({ ok: true, found: false, value: null }));
    window.electron = { ipcRenderer: { sendSync: ipc } } as unknown as NonNullable<Window['electron']>;
    expect(getLicenseRecord()).toEqual({});
    expect(ipc).toHaveBeenCalledWith('store-get-checked', STORAGE_KEYS.LICENSE);
  });
  it('rejects a confirmed but corrupt Electron JSON null without writing', () => {
    const ipc = vi.fn(() => ({ ok: true, found: true, value: null }));
    window.electron = { ipcRenderer: { sendSync: ipc } } as unknown as NonNullable<Window['electron']>;
    expect(() => getLicenseState(now)).toThrow();
    expect(ipc).not.toHaveBeenCalledWith('store-set', expect.anything(), expect.anything());
  });
  it('does not generate/cache a different device id on read error and recovers the original identity', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('synthetic unavailable identity'); });
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(() => getCurrentMachineId(false)).toThrow();
    expect(writes).not.toHaveBeenCalled();
    read.mockRestore();
    expect(getCurrentMachineId(false)).toBe('synthetic-machine');
  });
  it('does not acknowledge an Electron license write reported as false', () => {
    window.electron = { ipcRenderer: { sendSync: vi.fn(() => false) } } as unknown as NonNullable<Window['electron']>;
    expect(() => saveLicenseRecord(record)).toThrow();
  });
});

describe('F17 fresh read-only sale license boundary', () => {
  it.each([
    ['expired', { trialStartedAt: '2026-11-01T09:00:00Z', lastSeenAt: now.toISOString() }],
    ['clock anomaly', { ...record, lastSeenAt: '2026-12-03T09:00:00Z' }],
    ['not started', {}],
    ['invalid record', { trialStartedAt: 'unreadable' }],
  ])('rejects %s before invoice, FIFO, stock or money effects', (_label, denied) => {
    localStorage.setItem(STORAGE_KEYS.LICENSE, JSON.stringify(denied));
    const before = snapshot();
    const fifo = vi.spyOn(batchService, 'bulkCommitFIFOSales');
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(commit).toThrow();
    expect(fifo).not.toHaveBeenCalled();
    expect(writes).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
  });
  it('rejects unreadable storage before commit and permits the original ordinary trial after recovery', () => {
    const before = snapshot();
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === STORAGE_KEYS.LICENSE) throw new Error('synthetic license source error');
      return before[key] ?? null;
    });
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(commit).toThrow();
    expect(writes).not.toHaveBeenCalled();
    read.mockRestore();
    expect(snapshot()).toEqual(before);
    expect(commit().sale.total).toBe(200);
  });
  it('checks expiry between opening payment and commit using the injected date', () => {
    expect(getLicenseState(now).status).toBe('trial');
    vi.setSystemTime(new Date('2026-12-09T09:00:00Z'));
    const before = snapshot();
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(commit).toThrow();
    expect(writes).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
  });
  it('commits an ordinary allowed trial without touching the license record', () => {
    const license = localStorage.getItem(STORAGE_KEYS.LICENSE);
    expect(commit().sale.total).toBe(200);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('8');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.BATCHES)!)[0].remainingQty).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LICENSE)).toBe(license);
  });
});

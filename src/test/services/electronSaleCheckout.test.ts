import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assertElectronSaleReady, saveElectronCheckout } from '@/services/electronSaleCheckout';
import { SALE_RECOVERY_KEY } from '@/lib/saleWriteJournal';
import type { SaleResult } from '@/services/saleService';

const result: SaleResult = {
  sale: { id: 'sale-A', invoiceNumber: 'TEST-A', date: '2026-12-02T00:00:00Z', items: [], subtotal: 150, discount: 0, total: 150, totalCost: 100, grossProfit: 50, marginPct: 33.3, paymentMethod: 'cash', employee: 'test', voidedAt: null, voidReason: null, voidedBy: null },
  stockMovements: [], auditEntries: [],
};
let recovery: unknown;
let reply: unknown;
let saved: boolean;
let failDelete: boolean;
let commits: number;
beforeEach(() => {
  recovery = null; reply = { ok: true, saleId: 'sale-A' }; saved = true; failDelete = false; commits = 0;
  Object.defineProperty(window, 'electron', { configurable: true, value: { ipcRenderer: { sendSync: vi.fn((channel: string, key?: unknown, value?: unknown) => {
    if (channel === 'db-sync:checkout:status') return { ok: true, recovery };
    if (channel === 'store-set' && key === SALE_RECOVERY_KEY) { recovery = value; return true; }
    if (channel === 'store-delete') { if (failDelete) return false; recovery = null; return true; }
    if (channel === 'db-sync:checkout:commit') { commits++; return reply; }
    if (channel === 'db-sync:sales:get') return saved ? [{ id: 'sale-A' }] : [];
    return null;
  }) } } });
});
describe('Electron outcome acknowledgement', () => {
  it('reports an acknowledged atomic cash failure as total failure', () => {
    reply = { ok: false, error: 'synthetic wallet failure' }; saved = false;
    expect(() => saveElectronCheckout(result, [], false)).toThrow('synthetic wallet failure');
    expect(recovery).toBeNull();
  });
  it('reports a saved invoice after lost acknowledgement as saved-with-warning, not retryable failure', () => {
    reply = null;
    expect(saveElectronCheckout(result, [], false)).toContain('الفاتورة محفوظة');
    expect(commits).toBe(1);
  });
  it('blocks an ambiguous outcome after reopening without another commit', () => {
    reply = null; saved = false;
    expect(() => saveElectronCheckout(result, [], false)).toThrow('نتيجة الحفظ غير مؤكدة');
    expect(recovery).not.toBeNull();
    expect(() => assertElectronSaleReady()).toThrow('أوقف إعادة المحاولة');
    expect(commits).toBe(1);
  });
  it('does not convert recovery-marker cleanup failure after commit into sale failure', () => {
    failDelete = true;
    expect(saveElectronCheckout(result, [], false)).toContain('تم حفظ البيع');
    expect(() => assertElectronSaleReady()).toThrow('مراجعة');
  });
});

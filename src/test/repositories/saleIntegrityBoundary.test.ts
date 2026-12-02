import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sale } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';

const receipt = (overrides: Partial<Sale> = {}): Sale => ({
  id: 'receipt-1', invoiceNumber: 'ACC-000012', date: '2026-12-02T10:00:00.000Z',
  items: [{ productId: 'charger', name: 'Charger', qty: 1, price: 180, cost: 90, lineDiscount: 0 }],
  subtotal: 180, discount: 0, total: 180, totalCost: 90, grossProfit: 90, marginPct: 50,
  paymentMethod: 'cash', employee: 'Cashier', status: 'active',
  voidedAt: null, voidReason: null, voidedBy: null, ...overrides,
});

beforeEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  localStorage.clear();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

function electronBoundary(upsertResult: unknown, ...highwaterArgs: unknown[]) {
  const highwater = highwaterArgs.length ? highwaterArgs[0] : { prefix: 'ACC-', sequence: 24 };
  const sendSync = vi.fn((channel: string, ...args: unknown[]) => {
    if (channel === 'db-sync:sales:invoiceHighwater') return highwater;
    if (channel === 'db-sync:sales:upsert') return upsertResult;
    if (channel === 'db-sync:sales:get') return [receipt()];
    if (channel === 'store-get' && args[0] === STORAGE_KEYS.SALES) return [{ invoiceNumber: 'ACC-000003' }];
    return null;
  });
  Object.defineProperty(window, 'electron', { configurable: true, value: { ipcRenderer: { sendSync } } });
  return sendSync;
}

describe('sale numbering authoritative boundary', () => {
  it('uses confirmed active-prefix SQLite highwater instead of the renderer sales copy', async () => {
    const ipc = electronBoundary(receipt());
    localStorage.setItem('gx_invoice_counter_sales', '2');
    const { generateInvoiceNumber } = await import('@/services/saleService');
    expect(generateInvoiceNumber()).toBe('ACC-000025');
    expect(ipc).toHaveBeenCalledWith('db-sync:sales:invoiceHighwater', 'ACC-');
    expect(ipc.mock.calls.some(([channel]) => channel === 'db-sync:sales:get')).toBe(false);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('25');
  });

  it('preserves a renderer counter already ahead of SQLite', async () => {
    electronBoundary(receipt());
    localStorage.setItem('gx_invoice_counter_sales', '40');
    const { generateInvoiceNumber } = await import('@/services/saleService');
    expect(generateInvoiceNumber()).toBe('ACC-000041');
  });

  it.each([null, undefined, { prefix: 'OLD-', sequence: 24 }, { prefix: 'ACC-', sequence: -1 }, { prefix: 'ACC-', sequence: 1.5 }])(
    'fails closed on an unavailable or invalid SQLite highwater: %j', async (result) => {
      electronBoundary(receipt(), result);
      const { generateInvoiceNumber } = await import('@/services/saleService');
      expect(() => generateInvoiceNumber()).toThrow(/ترقيم/);
      expect(localStorage.getItem('gx_invoice_counter_sales')).toBeNull();
    },
  );

  it('does not replace an unreadable browser sales source with an empty sequence', async () => {
    localStorage.setItem(STORAGE_KEYS.SALES, '{unfinished');
    const { generateInvoiceNumber } = await import('@/services/saleService');
    expect(() => generateInvoiceNumber()).toThrow();
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBe('{unfinished');
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBeNull();
  });
});

describe('sale persistence durable acknowledgement', () => {
  it.each([null, undefined, false, { id: 'receipt-1' }, receipt({ total: 90 }), receipt({ invoiceNumber: 'ACC-000011' })])(
    'does not acknowledge a null, incomplete, or different Electron receipt: %j', async (result) => {
      const ipc = electronBoundary(result);
      const { saveSale } = await import('@/repositories/saleRepository');
      expect(() => saveSale(receipt())).toThrow(/تعذر تأكيد حفظ الفاتورة/);
      expect(ipc.mock.calls.filter(([channel]) => channel === 'db-sync:sales:upsert')).toHaveLength(1);
    },
  );

  it('accepts a normal Electron row without scanning the complete sales and items tables', async () => {
    const ipc = electronBoundary({ ...receipt(), customerId: null, customerName: null,
      cashAmount: null, cardAmount: null, items: [{ ...receipt().items[0], warehouseId: null, batches: [] }] });
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(receipt())).not.toThrow();
    expect(ipc.mock.calls.some(([channel]) => channel === 'db-sync:sales:get')).toBe(false);
  });

  it('accepts SQLite item ordering while retaining repeated identical lines', async () => {
    const first = receipt().items[0];
    const second = { ...first, price: 120, name: 'Cable', productId: 'cable' };
    const expected = receipt({ items: [first, second, first] });
    electronBoundary({ ...expected, items: [first, first, second] });
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(expected)).not.toThrow();
  });

  it('rejects a lost item even when all receipt header fields match', async () => {
    const expected = receipt({ items: [receipt().items[0], receipt().items[0]] });
    electronBoundary(receipt());
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(expected)).toThrow(/تعذر تأكيد حفظ الفاتورة/);
  });

  it('preserves browser legacy return metadata on status updates', async () => {
    const returned = receipt({ status: 'returned', returnedAt: '2026-12-02T12:00:00.000Z', returnRecordId: 'return-1' });
    const { saveSale, getSaleById } = await import('@/repositories/saleRepository');
    saveSale(returned);
    expect(getSaleById(returned.id)).toMatchObject(returned);
  });

  it('refuses to overwrite an unreadable browser sales source', async () => {
    localStorage.setItem(STORAGE_KEYS.SALES, '{unfinished');
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(receipt())).toThrow();
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBe('{unfinished');
  });
});


describe('receipt integrity contract across persistence boundaries', () => {
  it.each([
    { date: '2026-12-01T10:00:00.000Z' }, { subtotal: 100 }, { discount: 10 },
    { totalCost: 20 }, { grossProfit: 20 }, { marginPct: 10 }, { paymentMethod: 'card' },
    { cashAmount: 10 }, { cardAmount: 10 }, { employee: 'Other cashier' },
    { customerId: 'other-customer' }, { customerName: 'Other customer' },
    { status: 'deleted' }, { voidedAt: '2026-12-02T11:00:00.000Z' },
    { voidReason: 'Cancelled' }, { voidedBy: 'supervisor' },
  ])('rejects a changed consequential header field: %j', async (difference) => {
    electronBoundary({ ...receipt(), ...difference });
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(receipt())).toThrow(/تعذر تأكيد حفظ الفاتورة/);
  });

  it.each([
    { productId: 'other-product' }, { name: 'Other label' }, { qty: 2 },
    { price: 100 }, { cost: 20 }, { lineDiscount: 10 }, { warehouseId: 'other-warehouse' },
    { batches: [{ batchId: 'batch-1', qtyFromBatch: 1, costPrice: 90, salePrice: 180, profit: 90 }] },
  ])('rejects a changed consequential item field: %j', async (difference) => {
    electronBoundary({ ...receipt(), items: [{ ...receipt().items[0], ...difference }] });
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(receipt())).toThrow(/تعذر تأكيد حفظ الفاتورة/);
  });

  it('does not acknowledge a stale same-ID browser row or overwrite it in retries', async () => {
    const before = receipt({ total: 100 });
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([before]));
    const originalSet = localStorage.setItem;
    let writes = 0;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.SALES) { writes++; return; }
      originalSet.call(localStorage, key, value);
    });
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(receipt())).toThrow(/تعذر تأكيد حفظ الفاتورة/);
    expect(writes).toBe(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.SALES)!)).toEqual([before]);
  });

  it('does not turn an unreadable browser readback into success', async () => {
    const originalGet = localStorage.getItem;
    let salesReads = 0;
    vi.spyOn(localStorage, 'getItem').mockImplementation(key => {
      if (key === STORAGE_KEYS.SALES && ++salesReads > 1) throw new Error('Storage read unavailable');
      return originalGet.call(localStorage, key);
    });
    const { saveSale } = await import('@/repositories/saleRepository');
    expect(() => saveSale(receipt())).toThrow();
    expect(JSON.parse(originalGet.call(localStorage, STORAGE_KEYS.SALES)!)[0].id).toBe('receipt-1');
  });
});


it('reloads durable sales for inspection after an uncertain Electron acknowledgement', async () => {
  const ipc = electronBoundary(null);
  const { getAllSales, saveSale } = await import('@/repositories/saleRepository');
  expect(getAllSales()).toHaveLength(1);
  expect(() => saveSale(receipt())).toThrow(/تعذر تأكيد حفظ الفاتورة/);
  expect(getAllSales()).toHaveLength(1);
  expect(ipc.mock.calls.filter(([channel]) => channel === 'db-sync:sales:get')).toHaveLength(2);
});

it('formats a configured literal prefix using its own confirmed SQLite highwater', async () => {
  const ipc = electronBoundary(receipt(), { prefix: 'SL.', sequence: 32 });
  const original = ipc.getMockImplementation()!;
  ipc.mockImplementation((channel, ...args) => {
    if (channel === 'store-get' && args[0] === STORAGE_KEYS.INVOICE_SETTINGS) {
      return { sales: { prefix: 'SL.', padding: 4 } };
    }
    return original(channel, ...args);
  });
  const { generateInvoiceNumber } = await import('@/services/saleService');
  expect(generateInvoiceNumber()).toBe('SL.0033');
  expect(ipc).toHaveBeenCalledWith('db-sync:sales:invoiceHighwater', 'SL.');
});

import { beforeEach, describe, expect, it } from 'vitest';
import { nextInvoiceNumber, previewInvoiceNumber, storedInvoiceSequence } from '@/lib/invoiceNumbering';
import { STORAGE_KEYS } from '@/config';

beforeEach(() => localStorage.clear());

describe('nextInvoiceNumber persistence', () => {
  it('never reuses the number of a deleted purchase invoice', () => {
    const first = nextInvoiceNumber('purchase', []);
    const second = nextInvoiceNumber('purchase', [first]);
    expect(first).toBe('PI-0001');
    expect(second).toBe('PI-0002');
    // حذف آخر فاتورة: قائمة الأرقام الموجودة بقت فاضية لكن العدّاد محفوظ
    const third = nextInvoiceNumber('purchase', []);
    expect(third).toBe('PI-0003');
    expect(storedInvoiceSequence('purchase')).toBe(3);
  });

  it('continues the sequence after a prefix change instead of restarting at 1', () => {
    nextInvoiceNumber('return_', []);
    nextInvoiceNumber('return_', ['RET-0001']);
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify({ return_: { prefix: 'MR-', padding: 4 } }));
    expect(nextInvoiceNumber('return_', [])).toBe('MR-0003');
    expect(previewInvoiceNumber('return_')).toBe('MR-0004');
  });

  it('keeps counters independent per document type', () => {
    nextInvoiceNumber('purchase', []);
    nextInvoiceNumber('purchase', ['PI-0001']);
    expect(nextInvoiceNumber('repair', [])).toBe('REP-000001');
    expect(nextInvoiceNumber('expense', [])).toBe('EXP-000001');
  });

  it('still skips numbers that already exist even if the counter is behind', () => {
    expect(nextInvoiceNumber('purchase', ['PI-0001', 'PI-0005'])).toBe('PI-0006');
    expect(nextInvoiceNumber('purchase', [])).toBe('PI-0007');
  });
});

describe('Electron sales numbering', () => {
  it('continues after the max sequence stored in SQLite, not localStorage', async () => {
    localStorage.clear();
    Object.defineProperty(window, 'electron', {
      configurable: true,
      value: { ipcRenderer: { sendSync: (channel: string) => (channel === 'db-sync:sales:maxInvoiceSequence' ? 57 : null) } },
    });
    const { nextInvoiceNumber } = await import('@/lib/invoiceNumbering');
    const next = nextInvoiceNumber('sales', []);
    expect(next.endsWith('58')).toBe(true);
    Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
  });
});

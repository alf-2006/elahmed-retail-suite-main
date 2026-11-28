import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { previewInvoiceNumber, lastUsedInvoiceSequence } from '@/lib/invoiceNumbering';

describe('invoice numbering preview', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('counts returns saved with returnNumber (used to show RET-000001 again)', () => {
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify({
      return_: { prefix: 'RET-', padding: 6 },
    }));
    localStorage.setItem(STORAGE_KEYS.RETURNS, JSON.stringify([
      { returnNumber: 'RET-000001' },
      { returnNumber: 'RET-000002' },
      { returnNumber: 'RET-000004' },
    ]));

    expect(lastUsedInvoiceSequence('return_')).toBe(4);
    expect(previewInvoiceNumber('return_')).toBe('RET-000005');
  });

  it('still reads sales invoices by invoiceNumber', () => {
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify({
      sales: { prefix: 'SAL-', padding: 6 },
    }));
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([
      { invoiceNumber: 'SAL-000004' },
    ]));

    expect(previewInvoiceNumber('sales')).toBe('SAL-000005');
  });
});

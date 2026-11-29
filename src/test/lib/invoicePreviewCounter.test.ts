import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/localStorageHelper', () => ({
  getStorageItem: vi.fn(() => []),
}));

import { lastUsedInvoiceSequence, previewInvoiceNumber, storedInvoiceSequence } from '@/lib/invoiceNumbering';

describe('invoice numbering preview respects the stored sales counter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reads the persisted sales counter', () => {
    localStorage.setItem('gx_invoice_counter_sales', '14');
    expect(storedInvoiceSequence('sales')).toBe(14);
    expect(storedInvoiceSequence('expense')).toBe(0);
  });

  it('previews the next number after the counter even when the prefix changes', () => {
    localStorage.setItem('gx_invoice_counter_sales', '14');
    expect(previewInvoiceNumber('sales', { prefix: 'SL', padding: 4 })).toBe('SL0015');
  });

  it('shows the counter as the last used sequence', () => {
    localStorage.setItem('gx_invoice_counter_sales', '13');
    expect(lastUsedInvoiceSequence('sales')).toBe(13);
  });

  it('ignores a broken counter value', () => {
    localStorage.setItem('gx_invoice_counter_sales', 'abc');
    expect(storedInvoiceSequence('sales')).toBe(0);
  });
});

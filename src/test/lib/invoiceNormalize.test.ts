import { describe, expect, it } from 'vitest';
import { normalizeInvoiceNumbering } from '@/lib/invoiceNumbering';

describe('normalizeInvoiceNumbering', () => {
  it('restores the default padding when the user clears it to 0', () => {
    expect(normalizeInvoiceNumbering('sales', { prefix: 'SAL-', padding: 0 }))
      .toEqual({ prefix: 'SAL-', padding: 6 });
  });

  it('clamps huge padding values', () => {
    expect(normalizeInvoiceNumbering('purchase', { prefix: 'PUR-', padding: 50 }).padding).toBe(12);
  });

  it('caps a very long prefix so invoice numbers stay readable', () => {
    const result = normalizeInvoiceNumbering('sales', { prefix: 'X'.repeat(300), padding: 6 });
    expect(result.prefix.length).toBe(10);
    expect(result.prefix).toBe('XXXXXXXXXX');
  });
  it('trims the prefix and falls back when empty', () => {
    expect(normalizeInvoiceNumbering('expense', { prefix: '  ', padding: 4 }))
      .toEqual({ prefix: 'EXP-', padding: 4 });
    expect(normalizeInvoiceNumbering('expense', { prefix: ' E- ', padding: 4 }).prefix).toBe('E-');
  });
});

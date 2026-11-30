import { describe, expect, it } from 'vitest';
import { prepareSalesForExport, SALES_COLUMNS } from '@/services/excelService';
import type { Sale } from '@/domain/types';

const baseSale = {
  id: 'sale-1',
  invoiceNumber: 'SAL-000001',
  date: '2026-11-30T10:00:00.000Z',
  items: [{ name: 'جهاز', qty: 1 }],
  subtotal: 1000,
  discount: 0,
  total: 1000,
  totalCost: 800,
  grossProfit: 200,
  paymentMethod: 'cash',
  employee: 'مدير',
} as unknown as Sale;

describe('prepareSalesForExport', () => {
  it('marks active sales as مكتملة', () => {
    const [row] = prepareSalesForExport([{ ...baseSale, voidedAt: null }]);
    expect(row.status).toBe('مكتملة');
  });

  it('marks cancelled sales as ملغاة', () => {
    const [row] = prepareSalesForExport([{ ...baseSale, voidedAt: '2026-11-30T11:00:00.000Z' }]);
    expect(row.status).toBe('ملغاة');
  });

  it('exports the status column', () => {
    expect(SALES_COLUMNS.map((c) => c.key)).toContain('status');
  });
});

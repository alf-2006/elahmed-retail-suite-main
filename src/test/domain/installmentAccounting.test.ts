import { describe, expect, it } from 'vitest';
import { getInstallmentAccounting, installmentReturnError, summarizeInstallmentLedger } from '@/domain/installmentAccounting';
import type { InstallmentContract } from '@/domain/types';

const base = (overrides: Partial<InstallmentContract> = {}): InstallmentContract => ({
  id: 'c1',
  contractNumber: 'INS-0001',
  contractType: 'product',
  customerName: 'عميل',
  customerIdCard: '',
  guarantorName: '',
  guarantorIdCard: '',
  customerPhone: '',
  customerAddress: '',
  productName: 'هاتف',
  cashPrice: 10000,
  installmentPrice: 12000,
  downPayment: 2000,
  months: 3,
  monthlyInstallment: 3333.33,
  schedule: [],
  payments: [],
  paidTotal: 2000,
  remaining: 10000,
  status: 'active',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

describe('installment accounting', () => {
  it('recognizes merchandise once and keeps financing interest separate', () => {
    const accounting = getInstallmentAccounting(base({
      payments: [{ id: 'p1', amount: 1500, date: '2026-12-10', note: '' }],
      deliveryAccounting: {
        productId: 'product-1',
        merchandiseSellingPrice: 10000,
        fifoCost: 7000,
        fifoBatches: [],
        stockIssueReference: 'installment-delivery:c1',
        stockIssueStatus: 'issued',
        deliveredAt: '2026-12-01T00:00:00.000Z',
      },
    }));

    expect(accounting.merchandiseSellingPrice).toBe(10000);
    expect(accounting.principalReceivable).toBe(8000);
    expect(accounting.financingInterest).toBe(2000);
    expect(accounting.actualCashReceived).toBe(3500);
    expect(accounting.principalOutstanding).toBe(6500);
    expect(accounting.financingInterestOutstanding).toBe(2000);
  });

  it('does not turn old or cash-only contracts into merchandise sales', () => {
    const accounting = getInstallmentAccounting(base({ contractType: 'transfer' }));
    const legacy = getInstallmentAccounting(base());
    expect(accounting.isDeliveredProduct).toBe(false);
    expect(accounting.merchandiseSellingPrice).toBe(0);
    expect(legacy.isLegacyUnpostedContract).toBe(true);
    expect(legacy.merchandiseSellingPrice).toBe(0);
  });

  it('refuses automated return after any actual receipt', () => {
    expect(installmentReturnError(base())).toContain('لا يمكن إرجاع عقد');
    expect(installmentReturnError(base({ downPayment: 0, payments: [] }))).toBeNull();
  });

  it('provides a report/store summary without retroactive legacy recognition', () => {
    const summary = summarizeInstallmentLedger([
      base({
        deliveryAccounting: {
          productId: 'product-1',
          merchandiseSellingPrice: 10000,
          fifoCost: 7000,
          fifoBatches: [],
          stockIssueReference: 'installment-delivery:c1',
          stockIssueStatus: 'issued',
          deliveredAt: '2026-12-01T00:00:00.000Z',
        },
      }),
      base({ id: 'legacy', contractNumber: 'INS-0002' }),
    ]);
    expect(summary).toMatchObject({
      deliveredMerchandiseSales: 10000,
      fifoCogs: 7000,
      financingInterest: 2000,
      actualCashReceived: 2000,
      legacyContractCount: 1,
    });
  });
});

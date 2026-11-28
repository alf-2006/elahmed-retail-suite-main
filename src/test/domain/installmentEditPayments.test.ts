import { describe, expect, it } from 'vitest';
import { getContractEditPaymentConflict, getPaymentsTotal } from '@/domain/installments';
import type { InstallmentPayment } from '@/domain/types';

const payment = (amount: number): InstallmentPayment => ({
  id: crypto.randomUUID(),
  amount,
  date: '2026-11-28',
  note: '',
});

describe('getContractEditPaymentConflict', () => {
  it('allows editing when the new financed amount still covers recorded payments', () => {
    expect(getContractEditPaymentConflict(25000, 7500)).toBeNull();
    expect(getContractEditPaymentConflict(7500, 7500)).toBeNull();
    expect(getContractEditPaymentConflict(7500, 0)).toBeNull();
  });

  it('blocks lowering the financed amount below the money already collected', () => {
    const message = getContractEditPaymentConflict(4000, 7500);
    expect(message).not.toBeNull();
    expect(message).toContain('7,500');
    expect(message).toContain('4,000');
  });

  it('ignores floating point noise around the boundary', () => {
    expect(getContractEditPaymentConflict(1000, 1000.004)).toBeNull();
  });
});

describe('getPaymentsTotal', () => {
  it('sums payment amounts', () => {
    expect(getPaymentsTotal([payment(2500), payment(2500), payment(2500)])).toBe(7500);
    expect(getPaymentsTotal([])).toBe(0);
  });
});

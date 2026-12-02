import { beforeEach, describe, expect, it } from 'vitest';
import {
  generateInstallmentSchedule,
  installmentDraftError,
  MAX_INSTALLMENT_MONTHS,
  normalizeSchedule,
} from '@/domain/installments';
import { addContract, getContracts, updateContract } from '@/data/installmentsData';
import { MAX_MONEY_AMOUNT } from '@/domain/money';

const draft = {
  customFields: [{ id: 'independent-transaction-reference', label: 'مرجع المعاملة المستقلة', value: 'LIMITS-TEST' }],
  customerName: 'عميل اختبار',
  customerIdCard: '29001010101010',
  guarantorName: 'ضامن',
  guarantorIdCard: '29001010101011',
  customerPhone: '01000000000',
  customerAddress: 'القاهرة',
  productName: 'منتج',
  cashPrice: 10000,
  installmentPrice: 12000,
  downPayment: 2000,
  months: 10,
};

beforeEach(() => {
  localStorage.clear();
});

describe('installment contract limits', () => {
  it('caps the generated schedule instead of freezing on huge month counts', () => {
    const schedule = generateInstallmentSchedule(1e15, 100000, '2026-12-01');
    expect(schedule).toHaveLength(MAX_INSTALLMENT_MONTHS);
    expect(schedule.reduce((sum, item) => sum + item.amount, 0)).toBeLessThanOrEqual(MAX_MONEY_AMOUNT);
  });

  it('caps schedule rows read from storage', () => {
    const rows = Array.from({ length: 2000 }, (_, index) => ({
      id: `row-${index}`,
      month: index + 1,
      dueDate: '2026-12-01',
      amount: 10,
      paidAmount: 0,
      penalty: 0,
      paid: false,
      remainingAfter: 0,
      note: '',
    }));
    expect(normalizeSchedule(rows, 20000).length).toBeLessThanOrEqual(600);
  });

  it('rejects absurd amounts and month counts in the draft', () => {
    expect(installmentDraftError({ ...draft, installmentPrice: 1e15 })).toMatch(/الحد الأقصى/);
    expect(installmentDraftError({ ...draft, cashPrice: 1e15 })).toMatch(/السعر النقدي/);
    expect(installmentDraftError({ ...draft, downPayment: 20000 })).toMatch(/المقدم/);
    expect(installmentDraftError({ ...draft, months: 100000 })).toMatch(/عدد الأشهر/);
    expect(installmentDraftError({ ...draft, months: 2.5 })).toMatch(/عدد الأشهر/);
    expect(installmentDraftError(draft)).toBeNull();
  });

  it('throws from addContract and updateContract for invalid drafts', () => {
    expect(() => addContract({ ...draft, installmentPrice: 1e15 })).toThrow(/الحد الأقصى/);
    expect(getContracts()).toHaveLength(0);
    const contract = addContract(draft);
    expect(contract.months).toBe(10);
    expect(() => updateContract(contract.id, { months: 100000 })).toThrow(/عدد الأشهر/);
  });
});

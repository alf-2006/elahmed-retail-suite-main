import { beforeEach, describe, expect, it } from 'vitest';
import { addContract, getContracts, settleContractEarly } from '@/data/installmentsData';

const draft = () => ({
  contractType: 'product' as const,
  customerName: 'أحمد',
  customerPhone: '01000000000',
  customerAddress: 'القاهرة',
  customerIdCard: '',
  guarantorName: '',
  guarantorIdCard: '',
  guarantorPhone: '',
  guarantorAddress: '',
  productName: 'iPhone',
  cashPrice: 10000,
  installmentPrice: 12000,
  downPayment: 2000,
  months: 10,
  firstInstallmentDate: '2026-01-01',
  notes: '',
  customFields: [{ id: 'independent-transaction-reference', label: 'مرجع المعاملة المستقلة', value: 'SETTLEMENT-TEST' }],
});

describe('settleContractEarly', () => {
  beforeEach(() => localStorage.clear());

  it('clears the remaining balance when the discount covers it completely', () => {
    const contract = addContract(draft());
    expect(contract.remaining).toBe(10000);
    const settled = settleContractEarly(contract.id, 10000)!;
    expect(settled.remaining).toBe(0);
    expect(settled.status).toBe('completed');
    expect(settled.settledEarly).toBe(true);
    expect(getContracts()[0].remaining).toBe(0);
  });

  it('reduces the remaining balance by the discount for a partial settlement', () => {
    const contract = addContract(draft());
    const settled = settleContractEarly(contract.id, 3000)!;
    // دفع 7000 بعد خصم 3000 → صفر
    expect(settled.remaining).toBe(0);
    expect(settled.payments.reduce((s, p) => s + p.amount, 0)).toBe(7000);
  });

  it('never lets the discount exceed the outstanding balance', () => {
    const contract = addContract(draft());
    const settled = settleContractEarly(contract.id, 999999)!;
    expect(settled.remaining).toBe(0);
    expect(settled.settlementDiscount).toBe(10000);
  });

  it('settles with a smaller discount and a final payment', () => {
    const contract = addContract(draft());
    const settled = settleContractEarly(contract.id, 1000)!;
    expect(settled.remaining).toBe(0);
    expect(settled.payments.reduce((s, p) => s + p.amount, 0)).toBe(9000);
  });
});

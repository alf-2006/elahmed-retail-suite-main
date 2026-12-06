import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addCustomer, findOrCreateCustomerForInstallment, getCustomers, deleteCustomer } from '@/data/customersData';
import { addContract, getContracts, updateContract, addPaymentToContract } from '@/data/installmentsData';
import { installmentPartiesError } from '@/domain/installmentParties';
import { recordDefaultWalletMovement, getWallets, getTransactions } from '@/data/walletsData';
import { buildShiftSummary } from '@/data/shiftData';
import { STORAGE_KEYS } from '@/config';

const reference = (value: string) => [{ id: 'independent-transaction-reference', label: 'مرجع المعاملة المستقلة', value }];
const draft = (ref = 'TEST-234') => ({ customerName: 'عميل محلي', customerPhone: '', customerAddress: '', customerIdCard: '', guarantorName: '', guarantorIdCard: '', productName: 'تحويل محلي', contractType: 'transfer' as const, cashPrice: 10000, installmentPrice: 12000, downPayment: 2000, months: 2, customFields: reference(ref) });
beforeEach(() => { localStorage.clear(); delete window.electron; });
describe('REM-234 identity and independent transaction', () => {
  it('keeps explicit identity without phone or a changed name', () => {
    const original = addCustomer({ name: 'عميل محلي' });
    const linked = findOrCreateCustomerForInstallment({ name: 'اسم معدل', phone: '', customerId: original.id } as Parameters<typeof findOrCreateCustomerForInstallment>[0]);
    expect(linked.id).toBe(original.id);
    expect(getCustomers()).toHaveLength(1);
  });
  it('matches the CRM boundary: 80 accepted, 81 rejected', () => {
    expect(installmentPartiesError({ customerName: 'م'.repeat(80) })).toBeNull();
    expect(installmentPartiesError({ customerName: 'م'.repeat(81) })).not.toBeNull();
  });
  it('refuses duplicate independent transactions before writing a debt', () => {
    addContract(draft());
    const before = localStorage.getItem(STORAGE_KEYS.INSTALLMENTS);
    expect(() => addContract(draft(' test-234 '))).toThrow(/المعاملة/);
    expect(localStorage.getItem(STORAGE_KEYS.INSTALLMENTS)).toBe(before);
    expect(getContracts()).toHaveLength(1);
  });
  it('requires a transaction reference on new contracts', () => {
    expect(() => addContract({ ...draft(), customFields: [] })).toThrow(/مرجع/);
  });
  it('preserves customer and payments on edit, protects deletion, creates no sale', () => {
    const c = addCustomer({ name: 'عميل محلي' });
    const contract = addContract({ ...draft(), customerId: c.id });
    addPaymentToContract(contract.id, { amount: 1000, date: '2026-12-02', note: 'دفعة اختبار' });
    const updated = updateContract(contract.id, { customerName: 'اسم معدل' });
    expect(updated?.customerId).toBe(c.id);
    expect(updated?.payments).toHaveLength(1);
    expect(updated?.paidTotal).toBe(3000);
    expect(updated?.remaining).toBe(9000);
    expect(() => deleteCustomer(c.id)).toThrow(/عقد تقسيط/);
    expect(localStorage.getItem(STORAGE_KEYS.SALES)).toBeNull();
  });
});

// F13-ب: المبيعات ليست المقبوضات؛ لا نضيف المقدم إلى الإيراد مرتين.
it('accounts for 2000 down payment in the drawer, not a fake sales invoice', async () => {
  vi.useFakeTimers();
  try {
    const c = addContract(draft('CASH-234'));
    expect(await recordDefaultWalletMovement('deposit', 2000, 'مقدم اختبار', c.id, 'installment_down_payment')).toBe(true);
    expect((await getWallets())[0].balance).toBe(2000);
    const tx = await getTransactions();
    expect(tx).toHaveLength(1);
    expect(tx[0].reference).toBe(c.id);
    expect(tx[0].subType).toBe('installment_down_payment');
    // Keep the movement strictly before the exclusive closing boundary;
    // equal millisecond timestamps belong to the next shift by contract.
    vi.setSystemTime(new Date(Date.now() + 1));
    const shift = buildShiftSummary('test-owner', 2000);
    expect(shift.salesTotal).toBe(0);
    expect(shift.expectedCash).toBe(2000);
    expect(shift.cashDifference).toBe(0);
    updateContract(c.id, { customerAddress: 'عنوان معدل' });
    expect(await getTransactions()).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});

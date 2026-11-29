import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSupplier,
  addSupplierTransaction,
  getSuppliers,
  supplierBalanceError,
  updateSupplier,
} from '@/data/suppliersData';
import { MAX_MONEY_AMOUNT } from '@/domain/money';

beforeEach(() => {
  localStorage.clear();
});

describe('supplier balance and transaction limits', () => {
  it('rejects an absurd opening balance', () => {
    expect(() => addSupplier({ name: 'مورد ضخم', balance: 1e15 })).toThrow(/الحد الأقصى للرصيد/);
    expect(getSuppliers()).toHaveLength(0);
  });

  it('rejects a negative opening balance and allows zero', () => {
    expect(() => addSupplier({ name: 'مورد سالب', balance: -5 })).toThrow(/سالب/);
    const supplier = addSupplier({ name: 'مورد صفر', balance: 0 });
    expect(supplier.balance).toBe(0);
  });

  it('rejects updating a supplier with an out-of-range balance', () => {
    const supplier = addSupplier({ name: 'مورد عادي', balance: 500 });
    expect(() => updateSupplier(supplier.id, { balance: MAX_MONEY_AMOUNT + 1 })).toThrow(/الحد الأقصى للرصيد/);
    updateSupplier(supplier.id, { balance: 750 });
    expect(getSuppliers().find((item) => item.id === supplier.id)?.balance).toBe(750);
  });

  it('rejects non-positive and absurd supplier transactions', () => {
    const supplier = addSupplier({ name: 'مورد معاملات', balance: 0 });
    const base = {
      supplierId: supplier.id,
      supplierName: supplier.name,
      type: 'purchase' as const,
      createdBy: 'tester',
      createdAt: new Date().toISOString(),
    };
    expect(() => addSupplierTransaction({ ...base, amount: 0 })).toThrow(/أكبر من صفر/);
    expect(() => addSupplierTransaction({ ...base, amount: -100 })).toThrow(/أكبر من صفر/);
    expect(() => addSupplierTransaction({ ...base, amount: Number.NaN })).toThrow(/أكبر من صفر/);
    expect(() => addSupplierTransaction({ ...base, amount: 1e15 })).toThrow(/الحد الأقصى للمبلغ/);
    addSupplierTransaction({ ...base, amount: 1000 });
    expect(getSuppliers().find((item) => item.id === supplier.id)?.balance).toBe(1000);
  });

  it('does not allow paying a supplier more than owed', () => {
    const supplier = addSupplier({ name: 'مورد دين', balance: 300 });
    expect(() => addSupplierTransaction({
      supplierId: supplier.id,
      supplierName: supplier.name,
      type: 'payment',
      amount: 500,
      createdBy: 'tester',
      createdAt: new Date().toISOString(),
    })).toThrow(/أكبر من المستحق/);
    expect(getSuppliers().find((item) => item.id === supplier.id)?.balance).toBe(300);
  });

  it('returns Arabic messages from supplierBalanceError', () => {
    expect(supplierBalanceError(Number.NaN)).toMatch(/سالب/);
    expect(supplierBalanceError(-1)).toMatch(/سالب/);
    expect(supplierBalanceError(MAX_MONEY_AMOUNT + 1)).toMatch(/100,000,000/);
    expect(supplierBalanceError(0)).toBeNull();
    expect(supplierBalanceError(MAX_MONEY_AMOUNT)).toBeNull();
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { addDamagedItem, getDamagedItems } from '@/data/damagedData';
import { addEmployee, getEmployees } from '@/data/employeesData';
import { addOtherRevenue, getOtherRevenues } from '@/data/otherRevenueData';
import { addExpense, getExpenses } from '@/data/expensesData';
import { addReminder, getReminders } from '@/data/remindersData';
import { addWallet, deposit, getTransactions, recordSalePayment, reverseSalePayment } from '@/data/walletsData';
import { addPurchaseInvoice, applyPayment, getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { addSupplier } from '@/data/suppliersData';

// Regression coverage: local (localStorage) rows must survive a save -> load round trip
// with the same domain field names (totalLoss, category, reminderDate, baseSalary,
// reason, reference ...). Previously the normalizers only read legacy DB column
// names, which silently dropped these fields.

describe('local persistence round trip keeps domain fields', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps damaged item loss, category and reporter', () => {
    addDamagedItem({
      date: '2026-11-28',
      productName: 'iPhone 15 Pro Max',
      quantity: 1,
      costPrice: 35000,
      totalLoss: 35000,
      reason: 'كسر شاشة',
      category: 'mobile',
      addedBy: 'admin',
    });

    const [item] = getDamagedItems();
    expect(item.totalLoss).toBe(35000);
    expect(item.category).toBe('mobile');
    expect(item.addedBy).toBe('admin');
  });

  it('keeps the reminder date the user picked', () => {
    addReminder({
      title: 'اتصال بالمورد',
      reminderDate: '2026-12-15',
      category: 'supplier',
      priority: 'high',
      status: 'pending',
    });

    const [reminder] = getReminders();
    expect(reminder.reminderDate).toBe('2026-12-15');
  });

  it('keeps employee position, salary and active flag', () => {
    addEmployee({
      name: 'محمد كاشير',
      phone: '01000000000',
      position: 'كاشير',
      baseSalary: 6000,
      hireDate: '2026-11-28',
      isActive: true,
    });

    const [employee] = getEmployees();
    expect(employee.position).toBe('كاشير');
    expect(employee.baseSalary).toBe(6000);
    expect(employee.isActive).toBe(true);
  });

  it('keeps other revenue category', () => {
    addOtherRevenue({
      date: '2026-11-28',
      description: 'بيع كرتونة كفرات',
      amount: 500,
      category: 'بيع قطع غيار',
      addedBy: 'admin',
    });

    const [entry] = getOtherRevenues();
    expect(entry.category).toBe('بيع قطع غيار');
  });

  it('keeps expense addedBy', () => {
    addExpense({
      date: '2026-11-28',
      description: 'فاتورة كهرباء',
      amount: 300,
      category: 'utilities',
      addedBy: 'admin',
    });

    const [expense] = getExpenses();
    expect(expense.addedBy).toBe('admin');
  });

  it('keeps wallet transaction reason and reference', async () => {
    const wallet = await addWallet({ name: 'خزنة اختبار', balance: 0, icon: '💵', color: 'green', isDefault: true });
    await deposit(wallet.id, 1000, 'إيداع تجريبي', 'ref-1', 'manual');

    const [txn] = await getTransactions();
    expect(txn.reason).toBe('إيداع تجريبي');
    expect(txn.reference).toBe('ref-1');
    expect(txn.subType).toBe('manual');
  });

  it('reverses a sale payment on void after a reload', async () => {
    await addWallet({ name: 'خزنة البيع', balance: 0, icon: '💵', color: 'green', isDefault: true });
    const sale = { id: 'sale-1', invoiceNumber: 'INV-1', paymentMethod: 'cash' as const, total: 5000, voidedAt: null };

    await recordSalePayment(sale);
    // Simulate a page reload: transactions are read back through the normalizer.
    expect((await getTransactions()).length).toBe(1);

    await reverseSalePayment({ id: sale.id, invoiceNumber: sale.invoiceNumber, total: sale.total });

    const transactions = await getTransactions();
    expect(transactions).toHaveLength(2);
    expect(transactions[1]).toMatchObject({
      walletId: transactions[0].walletId,
      type: 'withdrawal',
      subType: 'sale_void',
      amount: 5000,
      reference: 'sale-1',
    });
  });
});

describe('sale analytics exclude returned/voided sales', () => {
  const baseSale = {
    id: 's1', invoiceNumber: 'INV-1', date: '2026-11-28', items: [], subtotal: 100,
    discount: 0, total: 100, totalCost: 60, grossProfit: 40, marginPct: 40,
    paymentMethod: 'cash' as const, employee: 'admin', voidedAt: null,
    voidReason: null, voidedBy: null,
  };

  it('treats status=deleted as inactive', async () => {
    const { isVoidedSale, filterActiveSales, summarizeSales } = await import('@/domain/calculations/salesAnalytics');
    expect(isVoidedSale({ ...baseSale, status: 'deleted' })).toBe(true);
    expect(filterActiveSales([baseSale, { ...baseSale, id: 's2', status: 'deleted' as const }])).toHaveLength(1);
    expect(summarizeSales([baseSale, { ...baseSale, id: 's2', status: 'deleted' as const }]).totalRevenue).toBe(100);
  });
});

describe('recordSaleRefund', () => {
  beforeEach(() => localStorage.clear());

  it('withdraws the refunded amount from the default wallet', async () => {
    const { recordSaleRefund, getTotalBalance } = await import('@/data/walletsData');
    await recordDefaultWalletDepositForTest();
    await recordSaleRefund({ id: 'sale-9', invoiceNumber: 'INV-9' }, 700);
    expect(await getTotalBalance()).toBe(300);
  });
});

async function recordDefaultWalletDepositForTest() {
  const { recordDefaultWalletMovement } = await import('@/data/walletsData');
  await recordDefaultWalletMovement('deposit', 1000, 'رصيد اختبار', 'seed', 'manual');
}

describe('split sale persistence', () => {
  beforeEach(() => localStorage.clear());

  it('keeps cashAmount and cardAmount through saveSale', async () => {
    const { saveSale, getAllSales } = await import('@/repositories/saleRepository');
    saveSale({
      id: 'split-1', invoiceNumber: 'INV-SPLIT', date: '2026-11-28T10:00:00.000Z', items: [],
      subtotal: 1000, discount: 0, total: 1000, totalCost: 700, grossProfit: 300, marginPct: 30,
      paymentMethod: 'split', cashAmount: 400, cardAmount: 600, employee: 'admin',
      voidedAt: null, voidReason: null, voidedBy: null,
    });
    const sale = getAllSales().find((item) => item.id === 'split-1');
    expect(sale?.cashAmount).toBe(400);
    expect(sale?.cardAmount).toBe(600);
  });
});

describe('purchase invoice payments', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns the updated invoice so the page can post the wallet withdrawal', () => {
    const supplier = addSupplier({ name: 'مورد اختبار', balance: 0 });
    const invoice = addPurchaseInvoice({
      supplierId: supplier.id,
      supplierName: supplier.name,
      totalAmount: 10000,
      paidAmount: 0,
      date: '2026-11-28',
      notes: '',
      createdBy: 'tester',
      items: [],
    } as never);
    expect(invoice.paidAmount).toBe(0);

    const updated = applyPayment(invoice.id, 4000);
    expect(updated).toBeDefined();
    expect(updated?.paidAmount).toBe(4000);
    expect(updated?.remaining).toBe(6000);

    const stored = getPurchaseInvoices().find((row) => row.id === invoice.id);
    expect(stored?.paidAmount).toBe(4000);
  });
});

describe('repair spare parts from local inventory', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('lists spare parts and deducts/restores stock', async () => {
    const { mobileSparePartsDB } = await import('@/data/subInventoryData');
    const { getAccessoryPartsForRepair, adjustSubInventoryStock } = await import('@/data/repairsData');
    const part = mobileSparePartsDB.add({
      name: 'شاشة iPhone 13',
      quantity: 5,
      costPrice: 200,
      salePrice: 300,
      category: 'شاشات',
      condition: 'new',
      profitMargin: 100,
      minStock: 1,
    });

    const parts = await getAccessoryPartsForRepair('mobile_spare_part');
    expect(parts.map((row) => row.name)).toContain('شاشة iPhone 13');
    expect(parts.find((row) => row.id === part.id)?.quantity).toBe(5);

    adjustSubInventoryStock('mobile_spare_part', part.id, -1);
    expect(mobileSparePartsDB.get().find((row) => row.id === part.id)?.quantity).toBe(4);

    adjustSubInventoryStock('mobile_spare_part', part.id, 1);
    expect(mobileSparePartsDB.get().find((row) => row.id === part.id)?.quantity).toBe(5);

    adjustSubInventoryStock('mobile_spare_part', 'custom-123', -1);
    expect(mobileSparePartsDB.get().find((row) => row.id === part.id)?.quantity).toBe(5);
  });
});

describe('expenses / other revenue post to the cash wallet', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('withdraws an expense from the default wallet and restores it on delete', async () => {
    const { deleteExpense } = await import('@/data/expensesData');
    const expense = addExpense({
      date: '2026-11-28', description: 'كهرباء', amount: 250, category: 'utilities', addedBy: 'admin',
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    let transactions = await getTransactions();
    expect(transactions.filter((t) => t.reference === expense.id && t.subType === 'expense')).toHaveLength(1);
    expect(transactions.find((t) => t.subType === 'expense')?.type).toBe('withdrawal');

    deleteExpense(expense.id);
    await new Promise((resolve) => setTimeout(resolve, 0));
    transactions = await getTransactions();
    expect(transactions.filter((t) => t.reference === expense.id && t.subType === 'expense_reversal')).toHaveLength(1);
  });

  it('deposits other revenue into the default wallet', async () => {
    const revenue = addOtherRevenue({
      date: '2026-11-28', description: 'بيع كرتون', amount: 400, category: 'other', addedBy: 'admin',
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const transactions = await getTransactions();
    const posted = transactions.filter((t) => t.reference === revenue.id && t.subType === 'other_revenue');
    expect(posted).toHaveLength(1);
    expect(posted[0].type).toBe('deposit');
  });
});

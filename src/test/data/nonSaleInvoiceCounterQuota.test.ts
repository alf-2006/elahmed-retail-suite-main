import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addPurchaseInvoice, getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { addRepairTicket, getRepairTickets } from '@/data/repairsData';
import { addExpense, getExpenses } from '@/data/expensesData';
import { addReturnRecord, getReturnRecords, reserveNextReturnNumber } from '@/data/returnsData';
import { getTransactions } from '@/data/walletsData';
import { getAllMovements } from '@/repositories/stockRepository';

const quotaError = () => new DOMException('quota exhausted', 'QuotaExceededError');

function blockCounter(key: string) {
  const originalSetItem = localStorage.setItem;
  let blocked = true;
  const spy = vi.spyOn(localStorage, 'setItem').mockImplementation((name, value) => {
    if (blocked && name === key) throw quotaError();
    return originalSetItem.call(localStorage, name, value);
  });
  return {
    release: () => { blocked = false; },
    restore: () => spy.mockRestore(),
  };
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'electron', { configurable: true, value: undefined });
});

describe('non-sale invoice counter quota callers', () => {
  it('purchase: fails before invoice/supplier effects, then retries with a unique number', () => {
    const quota = blockCounter('gx_invoice_counter_purchase');
    const data = {
      supplierName: 'مورد اختبار العداد', supplierId: undefined, invoiceDate: '2026-12-06',
      totalAmount: 250, paidAmount: 0, paymentMethod: 'credit' as const,
      items: [], notes: '', createdBy: 'quota-test',
    };
    expect(() => addPurchaseInvoice(data)).toThrow('عداد الفاتورة');
    expect(getPurchaseInvoices()).toHaveLength(0);
    quota.release();
    const saved = addPurchaseInvoice(data);
    expect(saved.invoiceNumber).toBe('PI-0001');
    expect(getPurchaseInvoices()).toHaveLength(1);
    quota.restore();
  });

  it('repair: fails before ticket persistence, then retries with a unique ticket number', async () => {
    const quota = blockCounter('gx_invoice_counter_repair');
    const data = { customer_name: 'عميل اختبار', device_model: 'Device X', device_category: 'mobile', status: 'received' as const };
    await expect(addRepairTicket(data)).rejects.toThrow('عداد الفاتورة');
    expect(await getRepairTickets()).toHaveLength(0);
    quota.release();
    const saved = await addRepairTicket(data);
    expect(saved.ticket_no).toBe('REP-000001');
    expect(await getRepairTickets()).toHaveLength(1);
    quota.restore();
  });

  it('expense: reserves the expense number before wallet/storage effects and retries uniquely', () => {
    const quota = blockCounter('gx_invoice_counter_expense');
    const data = { date: '2026-12-06', description: 'اختبار quota', amount: 250, category: 'other' as const, addedBy: 'quota-test' };
    expect(() => addExpense(data)).toThrow('عداد الفاتورة');
    expect(getExpenses()).toHaveLength(0);
    quota.release();
    const saved = addExpense(data);
    expect(saved.invoiceNumber).toBe('EXP-000001');
    expect(getExpenses()).toHaveLength(1);
    quota.restore();
  });

  it('return: reserves the number before the caller can touch refund/stock state', async () => {
    const quota = blockCounter('gx_invoice_counter_return');
    expect(() => reserveNextReturnNumber()).toThrow('عداد الفاتورة');
    expect(getReturnRecords()).toHaveLength(0);
    expect(getAllMovements()).toHaveLength(0);
    expect(await getTransactions()).toHaveLength(0);
    quota.release();
    const returnNumber = reserveNextReturnNumber();
    expect(returnNumber).toBe('RET-0001');
    const saved = addReturnRecord({
      returnNumber, originalInvoiceNumber: 'ACC-0001', originalSaleId: 'sale-1', date: '2026-12-06',
      items: [], totalRefund: 0, reason: 'اختبار', processedBy: 'quota-test',
    });
    expect(saved.returnNumber).toBe('RET-0001');
    expect(getReturnRecords()).toHaveLength(1);
    quota.restore();
  });
});

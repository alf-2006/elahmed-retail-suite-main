import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';

export type CustomerDebtStatus = 'open' | 'settled' | 'voided';

export interface CustomerDebtPayment {
  id: string;
  amount: number;
  date: string;
  note?: string;
}

export interface CustomerDebt {
  id: string;
  saleId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  originalAmount: number;
  paidAmount: number;
  remaining: number;
  status: CustomerDebtStatus;
  payments: CustomerDebtPayment[];
  createdAt: string;
  updatedAt: string;
}

const KEY = STORAGE_KEYS.CUSTOMER_DEBTS;

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeDebt(value: Partial<CustomerDebt>): CustomerDebt {
  const originalAmount = roundMoney(Math.max(0, Number(value.originalAmount) || 0));
  const payments = Array.isArray(value.payments) ? value.payments.map((payment) => ({
    id: String(payment.id || crypto.randomUUID()),
    amount: roundMoney(Math.max(0, Number(payment.amount) || 0)),
    date: String(payment.date || new Date().toISOString()),
    note: payment.note ? String(payment.note) : undefined,
  })) : [];
  const paidAmount = roundMoney(Math.min(originalAmount, payments.reduce((sum, payment) => sum + payment.amount, 0)));
  return {
    id: String(value.id || crypto.randomUUID()),
    saleId: String(value.saleId || ''),
    invoiceNumber: String(value.invoiceNumber || ''),
    customerId: String(value.customerId || ''),
    customerName: String(value.customerName || '').trim(),
    originalAmount,
    paidAmount,
    remaining: roundMoney(Math.max(0, originalAmount - paidAmount)),
    status: value.status === 'voided' ? 'voided' : (originalAmount > 0 && paidAmount >= originalAmount ? 'settled' : 'open'),
    payments,
    createdAt: String(value.createdAt || new Date().toISOString()),
    updatedAt: String(value.updatedAt || new Date().toISOString()),
  };
}

function readDebts(): CustomerDebt[] {
  const saved = hasElectronIpc()
    ? readElectronSync<Partial<CustomerDebt>[]>('db-sync:settings:get-json', [], KEY)
    : getStorageItem<Partial<CustomerDebt>[]>(KEY, []);
  return (Array.isArray(saved) ? saved : []).map(normalizeDebt);
}

function writeDebts(debts: CustomerDebt[]): void {
  if (hasElectronIpc()) {
    callElectronSync('db-sync:settings:set-json', KEY, debts);
    emitDataChange(KEY);
    return;
  }
  setStorageItem(KEY, debts);
}

export function getCustomerDebts(): CustomerDebt[] {
  return readDebts().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getCustomerDebtBySaleId(saleId: string): CustomerDebt | undefined {
  return getCustomerDebts().find((debt) => debt.saleId === saleId);
}

export function addCustomerDebt(input: {
  saleId: string;
  invoiceNumber: string;
  customerId?: string;
  customerName?: string;
  amount: number;
}): CustomerDebt {
  const customerId = String(input.customerId || '').trim();
  const customerName = String(input.customerName || '').trim();
  const amount = roundMoney(Number(input.amount));
  if (!customerId || customerId === '__cash__' || !customerName || customerName === 'عميل نقدي') {
    throw new Error('اختَر عميلاً مسجلاً قبل البيع الآجل');
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_MONEY_AMOUNT) {
    throw new Error('قيمة الدين غير صالحة');
  }
  const debts = readDebts();
  if (debts.some((debt) => debt.saleId === input.saleId)) {
    throw new Error('الدين مسجل بالفعل لهذه الفاتورة');
  }
  const now = new Date().toISOString();
  const debt: CustomerDebt = normalizeDebt({
    id: `debt-${input.saleId}`,
    saleId: input.saleId,
    invoiceNumber: input.invoiceNumber,
    customerId,
    customerName,
    originalAmount: amount,
    paidAmount: 0,
    payments: [],
    status: 'open',
    createdAt: now,
    updatedAt: now,
  });
  writeDebts([...debts, debt]);
  return debt;
}

export function addCustomerDebtPayment(debtId: string, amount: number, note?: string): CustomerDebt {
  const paid = roundMoney(Number(amount));
  if (!Number.isFinite(paid) || paid <= 0 || paid > MAX_MONEY_AMOUNT) throw new Error('مبلغ دفعة الدين غير صالح');
  const debts = readDebts();
  const current = debts.find((debt) => debt.id === debtId);
  if (!current || current.status === 'voided') throw new Error('الدين غير موجود أو ملغى');
  if (paid > current.remaining + 0.005) throw new Error('دفعة الدين أكبر من المتبقي');
  const updated = normalizeDebt({
    ...current,
    payments: [...current.payments, { id: crypto.randomUUID(), amount: paid, date: new Date().toISOString(), note }],
    updatedAt: new Date().toISOString(),
  });
  writeDebts(debts.map((debt) => debt.id === debtId ? updated : debt));
  return updated;
}

export function voidCustomerDebtBySaleId(saleId: string): CustomerDebt | undefined {
  const debts = readDebts();
  const current = debts.find((debt) => debt.saleId === saleId);
  if (!current) return undefined;
  const updated = normalizeDebt({ ...current, status: 'voided', updatedAt: new Date().toISOString() });
  writeDebts(debts.map((debt) => debt.id === current.id ? updated : debt));
  return updated;
}

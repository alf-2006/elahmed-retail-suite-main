// ============================================================
// Wallets Data Layer
// ============================================================

import { STORAGE_KEYS } from '@/config';
import type { Sale } from '@/domain/types';
import { MAX_MONEY_AMOUNT, moneyAmountError } from '@/domain/money';
import { hasElectronIpc } from '@/lib/electronDataBridge';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { normalizeWalletName, normalizeWalletReason, walletDeleteError, walletNameError } from '@/domain/walletText';

const WALLETS_KEY = STORAGE_KEYS.WALLETS;
const TRANSACTIONS_KEY = STORAGE_KEYS.WALLET_TRANSACTIONS;

export type TransactionType = 'deposit' | 'withdrawal' | 'transfer_in' | 'transfer_out';

export interface Wallet {
  id: string;
  name: string;
  balance: number;
  icon: string;
  color: string;
  isDefault: boolean;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  walletId: string;
  type: TransactionType;
  subType?: string;
  amount: number;
  reason: string;
  relatedWalletId?: string;
  relatedWalletName?: string;
  date: string;
  reference?: string;
}

interface WalletRow {
  id: string;
  name: string;
  type?: string | null;
  balance?: number | null;
  isDefault?: number | boolean | null;
  icon?: string | null;
  color?: string | null;
  createdAt?: string | null;
}

interface SafeTransactionRow {
  id: string;
  walletId: string;
  type: TransactionType;
  subType?: string | null;
  amount?: number | null;
  description?: string | null;
  reason?: string | null;
  relatedId?: string | null;
  reference?: string | null;
  date?: string | null;
  relatedWalletId?: string | null;
  relatedWalletName?: string | null;
  createdAt?: string | null;
}

const DEFAULT_WALLETS: Wallet[] = [
  {
    id: 'wallet_cash',
    name: 'الصندوق',
    balance: 0,
    icon: '💵',
    color: 'bg-emerald-100 text-emerald-700',
    isDefault: true,
    createdAt: new Date().toISOString(),
  },
];

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function defaultIconForType(type: string): string {
  if (type === 'bank') return '🏦';
  if (type === 'card') return '💳';
  if (type === 'transfer') return '📲';
  return '💵';
}

function normalizeWallet(row: Partial<WalletRow>): Wallet {
  const type = String(row.type ?? 'cash');
  return {
    id: String(row.id ?? crypto.randomUUID()),
    name: normalizeWalletName(String(row.name ?? '')),
    balance: toNumber(row.balance),
    icon: String(row.icon ?? defaultIconForType(type)),
    color: String(row.color ?? DEFAULT_WALLETS[0].color),
    isDefault: Boolean(row.isDefault),
    createdAt: String(row.createdAt ?? new Date().toISOString()),
  };
}

function normalizeTransaction(row: Partial<SafeTransactionRow>): WalletTransaction {
  return {
    id: String(row.id ?? crypto.randomUUID()),
    walletId: String(row.walletId ?? ''),
    type: (row.type ?? 'deposit') as TransactionType,
    subType: row.subType ? String(row.subType) : undefined,
    amount: toNumber(row.amount),
    // Local rows already use the domain field names; DB rows use column names.
    reason: normalizeWalletReason(String(row.reason ?? row.description ?? '')),
    date: String(row.date ?? row.createdAt ?? new Date().toISOString()),
    reference: row.reference ? String(row.reference) : (row.relatedId ? String(row.relatedId) : undefined),
    relatedWalletId: row.relatedWalletId ? String(row.relatedWalletId) : undefined,
    relatedWalletName: row.relatedWalletName ? String(row.relatedWalletName) : undefined,
  };
}

function loadLocalWallets(): Wallet[] {
  const wallets = getStorageItem<Wallet[]>(WALLETS_KEY, []);
  const walletsArray = Array.isArray(wallets) ? wallets : [];
  if (walletsArray.length > 0) return walletsArray.map(normalizeWallet);
  setStorageItem(WALLETS_KEY, DEFAULT_WALLETS);
  return DEFAULT_WALLETS.map(normalizeWallet);
}

function saveLocalWallets(wallets: Wallet[]): void {
  setStorageItem(WALLETS_KEY, wallets.map((wallet) => ({ ...wallet, balance: 0 })));
}

function loadLocalTransactions(): WalletTransaction[] {
  const saved = getStorageItem<WalletTransaction[]>(TRANSACTIONS_KEY, []);
  return (Array.isArray(saved) ? saved : []).map(normalizeTransaction);
}

function saveLocalTransactions(transactions: WalletTransaction[]): void {
  setStorageItem(TRANSACTIONS_KEY, transactions);
}

type ElectronBridge = NonNullable<typeof window.electron>;

/**
 * Narrowed accessor for the Electron preload bridge: returns it only when IPC is
 * actually available, so callers never touch `window.electron` when it is undefined
 * (browser/localStorage fallback path).
 */
function getElectronWalletBridge(): ElectronBridge | null {
  if (!hasElectronIpc()) return null;
  return window.electron ?? null;
}

async function readElectronWalletRows(electron: ElectronBridge): Promise<WalletRow[]> {
  const rows = await electron.ipcRenderer.invoke('db:wallets:get');
  const list = Array.isArray(rows) ? (rows as WalletRow[]) : [];
  if (list.length > 0) return list;

  await electron.ipcRenderer.invoke('db:wallets:add', {
    id: DEFAULT_WALLETS[0].id,
    name: DEFAULT_WALLETS[0].name,
    type: 'cash',
    balance: 0,
    isDefault: true,
    icon: DEFAULT_WALLETS[0].icon,
    color: DEFAULT_WALLETS[0].color,
    createdAt: DEFAULT_WALLETS[0].createdAt,
  });

  const nextRows = await electron.ipcRenderer.invoke('db:wallets:get');
  return Array.isArray(nextRows) ? (nextRows as WalletRow[]) : [];
}

async function getWalletMetadata(): Promise<Wallet[]> {
  const electron = getElectronWalletBridge();
  if (electron) {
    return (await readElectronWalletRows(electron)).map(normalizeWallet);
  }

  return loadLocalWallets();
}

export async function getWallets(): Promise<Wallet[]> {
  const [wallets, transactions] = await Promise.all([getWalletMetadata(), getTransactions()]);
  // نجمع بالقرش كأعداد صحيحة حتى لا يتحول 0.70 + 0.10 إلى 0.7999999999999999
  // فتُرفض عملية سحب لكامل الرصيد المعروض.
  const balances = new Map<string, number>();

  for (const transaction of transactions) {
    const current = balances.get(transaction.walletId) ?? 0;
    const amountCents = Math.round(Number(transaction.amount) * 100);
    const delta = transaction.type === 'deposit' || transaction.type === 'transfer_in'
      ? amountCents
      : -amountCents;
    balances.set(transaction.walletId, current + delta);
  }

  return wallets.map((wallet) => ({
    ...wallet,
    balance: (balances.get(wallet.id) ?? 0) / 100,
  }));
}

export async function addWallet(data: Omit<Wallet, 'id' | 'createdAt'>): Promise<Wallet> {
  const existingWallets = await getWalletMetadata();
  const nameError = walletNameError(data.name, existingWallets.map((wallet) => wallet.name));
  if (nameError) throw new Error(nameError);
  const openingBalance = Math.max(0, toNumber(data.balance));
  const walletSeed = normalizeWallet({
    id: crypto.randomUUID(),
    name: data.name,
    icon: data.icon,
    color: data.color,
    isDefault: data.isDefault,
    balance: 0,
    createdAt: new Date().toISOString(),
  });

  let wallet = walletSeed;

  const electron = getElectronWalletBridge();
  if (electron) {
    const saved = await electron.ipcRenderer.invoke('db:wallets:add', {
      id: walletSeed.id,
      name: walletSeed.name,
      type: 'cash',
      balance: 0,
      isDefault: walletSeed.isDefault,
      icon: walletSeed.icon,
      color: walletSeed.color,
      createdAt: walletSeed.createdAt,
    });
    wallet = normalizeWallet((saved as WalletRow | undefined) ?? walletSeed);
  } else {
    saveLocalWallets([...existingWallets, walletSeed]);
  }

  if (openingBalance > 0) {
    await deposit(wallet.id, openingBalance, 'رصيد افتتاحي', undefined, 'opening_balance');
  }

  return { ...wallet, balance: openingBalance };
}

export async function updateWallet(id: string, data: Partial<Wallet>): Promise<void> {
  if (typeof data.name === 'string') {
    const wallets = await getWalletMetadata();
    const nameError = walletNameError(
      data.name,
      wallets.filter((wallet) => wallet.id !== id).map((wallet) => wallet.name),
    );
    if (nameError) throw new Error(nameError);
  }
  const electron = getElectronWalletBridge();
  if (electron) {
    await electron.ipcRenderer.invoke('db:wallets:update', id, {
      name: data.name,
      isDefault: data.isDefault,
      icon: data.icon,
      color: data.color,
    });
    return;
  }

  const wallets = await getWalletMetadata();
  saveLocalWallets(wallets.map((wallet) => (
    wallet.id === id ? { ...wallet, ...data, balance: 0 } : wallet
  )));
}

export async function deleteWallet(id: string): Promise<void> {
  const currentBalance = (await getWallets()).find((wallet) => wallet.id === id)?.balance ?? 0;
  const balanceError = walletDeleteError(currentBalance);
  if (balanceError) throw new Error(balanceError);
  // حذف محفظة رصيدها صفر كان يمسح كل سجل حركاتها، فتتغير تقارير الشهر
  // بأثر رجعي. نمنع الحذف إن وُجد سجل حركات.
  const walletTransactions = (await getTransactions()).filter((transaction) => transaction.walletId === id);
  if (walletTransactions.length > 0) {
    throw new Error('لا يمكن حذف محفظة لها حركات مسجلة — حفاظًا على سجل التقارير. انقل رصيدها واتركها.');
  }
  const electron = getElectronWalletBridge();
  if (electron) {
    const deleted = await electron.ipcRenderer.invoke('db:wallets:delete', id);
    if (!deleted) {
      throw new Error('تعذر حذف المحفظة');
    }
    return;
  }

  saveLocalWallets((await getWalletMetadata()).filter((wallet) => wallet.id !== id));
  saveLocalTransactions(loadLocalTransactions().filter((transaction) => transaction.walletId !== id));
}

export async function getTotalBalance(): Promise<number> {
  const wallets = await getWallets();
  return wallets.reduce((sum, wallet) => sum + wallet.balance, 0);
}

export async function getTransactions(walletId?: string): Promise<WalletTransaction[]> {
  const electron = getElectronWalletBridge();
  if (electron) {
    try {
      const rows = await electron.ipcRenderer.invoke('db:safe_transactions:get', walletId);
      const transactions = Array.isArray(rows) ? (rows as SafeTransactionRow[]).map(normalizeTransaction) : [];
      return walletId ? transactions.filter((transaction) => transaction.walletId === walletId) : transactions;
    } catch (error) {
      console.error('Failed to get safe transactions', error);
      return [];
    }
  }

  const transactions = loadLocalTransactions();
  return walletId ? transactions.filter((transaction) => transaction.walletId === walletId) : transactions;
}

async function addTransaction(transaction: Omit<WalletTransaction, 'id' | 'date'>): Promise<WalletTransaction> {
  const amountError = moneyAmountError(transaction.amount);
  if (amountError) {
    throw new Error(amountError);
  }
  const safeTransaction = { ...transaction, amount: Math.min(transaction.amount, MAX_MONEY_AMOUNT) };
  const electron = getElectronWalletBridge();
  if (electron) {
    const saved = await electron.ipcRenderer.invoke('db:safe_transactions:add', {
      walletId: safeTransaction.walletId,
      type: safeTransaction.type,
      subType: safeTransaction.subType ?? null,
      amount: safeTransaction.amount,
      description: safeTransaction.reason,
      relatedId: safeTransaction.reference,
      affectsCapital: true,
      affectsProfit: false,
    });
    return normalizeTransaction((saved as SafeTransactionRow | undefined) ?? {
      ...safeTransaction,
      createdAt: new Date().toISOString(),
    });
  }

  const nextTransaction: WalletTransaction = {
    ...safeTransaction,
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
  };
  saveLocalTransactions([...loadLocalTransactions(), nextTransaction]);
  return nextTransaction;
}

async function getDefaultWallet(): Promise<Wallet | undefined> {
  const wallets = await getWallets();
  return wallets.find((wallet) => wallet.isDefault) ?? wallets[0];
}

function isSaleLedgerEntry(transaction: WalletTransaction, saleId: string): boolean {
  return transaction.reference === saleId && transaction.subType?.startsWith('sale_') === true;
}

export async function recordSalePayment(
  sale: Pick<Sale, 'id' | 'invoiceNumber' | 'paymentMethod' | 'total' | 'voidedAt'> & Partial<Pick<Sale, 'cashAmount' | 'cardAmount'>>,
): Promise<void> {
  if (sale.total <= 0 || sale.voidedAt) return;

  // الدرج يستقبل الجزء النقدي فقط: البطاقة لا تدخل الخزنة،
  // والدفع المختلط يُوزَّع بنسبة الجزء النقدي (نفس منطق المرتجع والإلغاء).
  const cashAmount = cashShareOfSale(sale as SaleCashInfo, sale.total);
  if (cashAmount <= 0) return;

  const wallet = await getDefaultWallet();
  if (!wallet) return;

  const existing = await getTransactions(wallet.id);
  if (existing.some((transaction) => isSaleLedgerEntry(transaction, sale.id))) {
    return;
  }

  await addTransaction({
    walletId: wallet.id,
    type: 'deposit',
    subType: `sale_${sale.paymentMethod}`,
    amount: cashAmount,
    reason: `Sale ${sale.invoiceNumber}`,
    reference: sale.id,
  });
}

type SaleCashInfo = Pick<Sale, 'total' | 'paymentMethod'> & Partial<Pick<Sale, 'cashAmount' | 'cardAmount'>>;

/**
 * الجزء النقدي فعليًا من مبلغ على فاتورة: البطاقة لا تدخل الدرج،
 * والدفع المختلط يُوزَّع بنسبة الجزء النقدي من إجمالي الفاتورة.
 */
export function cashShareOfSale(sale: SaleCashInfo, amount: number): number {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (sale.paymentMethod === 'card') return 0;
  if (sale.paymentMethod === 'split') {
    const total = Number(sale.total) || 0;
    const cash = Math.max(0, Number(sale.cashAmount) || 0);
    if (total <= 0) return Math.min(value, cash);
    return Math.min(value, Math.round(((value * cash) / total) * 100) / 100);
  }
  return value;
}

export async function reverseSalePayment(sale: Pick<Sale, 'id' | 'invoiceNumber' | 'total'> & Partial<Pick<Sale, 'paymentMethod' | 'cashAmount' | 'cardAmount'>>): Promise<void> {
  const wallet = await getDefaultWallet();
  if (!wallet) return;

  const existing = await getTransactions(wallet.id);
  // نعكس المبلغ الذي أُودِع فعلاً لهذه الفاتورة (وليس المبلغ المحسوب نظريًا)،
  // حتى تُعكس الفواتير القديمة التي أودعت المبلغ كاملاً رغم أنها مختلطة/بطاقة.
  const posted = existing
    .filter((transaction) => isSaleLedgerEntry(transaction, sale.id) && transaction.type === 'deposit')
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const alreadyReversed = existing.some((transaction) => transaction.reference === sale.id && transaction.subType === 'sale_void');

  if (posted <= 0 || alreadyReversed) return;

  await addTransaction({
    walletId: wallet.id,
    type: 'withdrawal',
    subType: 'sale_void',
    amount: Math.round(posted * 100) / 100,
    reason: `Void sale ${sale.invoiceNumber}`,
    reference: sale.id,
  });
}

/**
 * Refunds part (or all) of a sale from the default wallet without touching the
 * original sale ledger entry. Used by the returns page (partial and full).
 */
export async function recordSaleRefund(
  sale: Pick<Sale, 'id' | 'invoiceNumber'> & Partial<SaleCashInfo>,
  amount: number,
): Promise<boolean> {
  const cashAmount = sale.paymentMethod ? cashShareOfSale(sale as SaleCashInfo, amount) : amount;
  if (cashAmount <= 0) return false;
  const wallet = await getDefaultWallet();
  if (!wallet) return false;
  await recordDefaultWalletMovement(
    'withdrawal',
    cashAmount,
    `مرتجع فاتورة ${sale.invoiceNumber}`,
    sale.id,
    'sale_refund',
  );
  return true;
}

const REPAIR_PAYMENT_SUBTYPES = new Set(['repair_deposit', 'repair_payment']);
const REPAIR_ADJUSTMENT_SUBTYPE = 'repair_adjustment';
const REPAIR_DELETED_SUBTYPE = 'repair_ticket_deleted';

function repairNetPosted(
  transactions: WalletTransaction[],
  ticketId: string,
): number {
  let net = 0;
  for (const transaction of transactions) {
    if (transaction.reference !== ticketId) continue;
    if (transaction.type === 'deposit' && REPAIR_PAYMENT_SUBTYPES.has(transaction.subType ?? '')) net += transaction.amount;
    if (transaction.type === 'withdrawal' && (transaction.subType === REPAIR_ADJUSTMENT_SUBTYPE || transaction.subType === REPAIR_DELETED_SUBTYPE)) net -= transaction.amount;
  }
  return Math.round(net * 100) / 100;
}

/**
 * يزامن فلوس تذكرة الصيانة على الخزنة مع السعر النهائي.
 * يستخدم عند تسليم التذكرة (يدفع المتبقي) وعند تعديل سعر تذكرة مسلَّمة
 * (يحصّل الفرق أو يرد الزيادة)، حتى لا يختلف سعر الفاتورة عن النقدية الفعلية.
 */
export async function syncRepairTicketPayment(
  ticket: { id: string; ticketNumber: string; customerName: string },
  targetAmount: number,
): Promise<number> {
  const wallet = await getDefaultWallet();
  if (!wallet) return 0;
  const existing = await getTransactions(wallet.id);
  const target = Math.max(0, Math.round(Number(targetAmount) * 100) / 100);
  const delta = Math.round((target - repairNetPosted(existing, ticket.id)) * 100) / 100;
  if (delta > 0) {
    await addTransaction({
      walletId: wallet.id,
      type: 'deposit',
      subType: 'repair_payment',
      amount: delta,
      reason: `تحصيل صيانة ${ticket.ticketNumber} — ${ticket.customerName}`,
      reference: ticket.id,
    });
  } else if (delta < 0) {
    await addTransaction({
      walletId: wallet.id,
      type: 'withdrawal',
      subType: REPAIR_ADJUSTMENT_SUBTYPE,
      amount: Math.abs(delta),
      reason: `تعديل سعر صيانة ${ticket.ticketNumber} — ${ticket.customerName}`,
      reference: ticket.id,
    });
  }
  return delta;
}

/** يعكس كل فلوس تذكرة صيانة محذوفة من الخزنة. */
export async function reverseRepairTicketPayments(ticketId: string, ticketNumber: string): Promise<number> {
  const wallet = await getDefaultWallet();
  if (!wallet) return 0;
  const existing = await getTransactions(wallet.id);
  const net = repairNetPosted(existing, ticketId);
  if (net <= 0) return 0;
  await addTransaction({
    walletId: wallet.id,
    type: 'withdrawal',
    subType: REPAIR_DELETED_SUBTYPE,
    amount: net,
    reason: `حذف تذكرة صيانة ${ticketNumber}`,
    reference: ticketId,
  });
  return net;
}
/**
 * يعكس كل الحركات المسجلة على المحفظة الافتراضية لعقد تقسيط (المقدم + الدفعات).
 * يُستخدم عند حذف العقد حتى لا تبقى فلوس مودعة في المحفظة مقابل عقد غير موجود.
 * المرجع يكون معرف العقد نفسه للمقدم و`contractId:paymentId` لكل دفعة.
 */
export async function reverseInstallmentContractPayments(contractId: string, contractNumber: string): Promise<number> {
  // الفلوس اتسجلت على الخزنة الافتراضية وقت الدفع، والافتراضي ممكن يكون
  // اتغير بعدها؛ العكس لازم يرجع من نفس الخزنة اللي استلمت مش من الافتراضي الحالي.
  const allTransactions = await getTransactions();
  const alreadyReversed = allTransactions.some((transaction) => transaction.reference === contractId && transaction.subType === 'installment_contract_deleted');
  if (alreadyReversed) return 0;

  const perWallet = new Map<string, number>();
  allTransactions
    .filter((transaction) => {
      if (transaction.type !== 'deposit') return false;
      const ref = transaction.reference || '';
      return ref === contractId || ref.startsWith(`${contractId}:`);
    })
    .forEach((transaction) => {
      perWallet.set(transaction.walletId, (perWallet.get(transaction.walletId) ?? 0) + transaction.amount);
    });

  let reversed = 0;
  for (const [walletId, amount] of perWallet.entries()) {
    const safeAmount = Math.round(amount * 100) / 100;
    if (safeAmount <= 0) continue;
    await addTransaction({
      walletId,
      type: 'withdrawal',
      subType: 'installment_contract_deleted',
      amount: safeAmount,
      reason: `حذف عقد تقسيط ${contractNumber}`,
      reference: contractId,
    });
    reversed += safeAmount;
  }
  return Math.round(reversed * 100) / 100;
}
/**
 * Posts a movement on the default wallet. Silently ignores non-positive amounts
 * or a missing wallet so it never blocks the primary business action.
 */
export async function recordDefaultWalletMovement(
  type: 'deposit' | 'withdrawal',
  amount: number,
  reason: string,
  reference?: string,
  subType?: string,
): Promise<boolean> {
  if (!Number.isFinite(amount) || amount <= 0) return false;

  const wallet = await getDefaultWallet();
  // بدون خزنة افتراضية الحركة كانت بتضيع بصمت؛ نرجع false للمتصل ينبّه المستخدم.
  if (!wallet) return false;

  await addTransaction({
    walletId: wallet.id,
    type,
    subType: subType ?? type,
    amount,
    reason,
    reference,
  });
  return true;
}

/**
 * Posts one installment cash receipt exactly once. A financed balance is never
 * posted here: callers must pass only money actually received at the drawer.
 */
export async function recordInstallmentCashReceipt(
  contractId: string,
  amount: number,
  reason: string,
  reference: string,
  subType: 'installment_down_payment' | 'installment_payment',
): Promise<boolean> {
  if (!Number.isFinite(amount) || amount <= 0) return false;
  const existing = await getTransactions();
  if (existing.some((transaction) => transaction.reference === reference && transaction.subType === subType && transaction.type === 'deposit')) {
    return true;
  }
  const posted = await recordDefaultWalletMovement('deposit', amount, reason, reference, subType);
  if (!posted) throw new Error(`تعذر تسجيل المقبوض النقدي للعقد ${contractId} في الخزنة`);
  return true;
}

/** Returns net cash actually posted for a contract, never the scheduled debt. */
export async function getInstallmentPostedCash(contractId: string): Promise<number> {
  const transactions = await getTransactions();
  const net = transactions.reduce((total, transaction) => {
    const reference = transaction.reference || '';
    if (transaction.type === 'deposit' && (reference === contractId || reference.startsWith(`${contractId}:`))
      && (transaction.subType === 'installment_down_payment' || transaction.subType === 'installment_payment')) {
      return total + transaction.amount;
    }
    if (transaction.type === 'withdrawal' && reference === contractId && transaction.subType === 'installment_receipt_reversal') {
      return total - transaction.amount;
    }
    return total;
  }, 0);
  return Math.round(Math.max(0, net) * 100) / 100;
}

export async function deposit(
  walletId: string,
  amount: number,
  reason: string,
  reference?: string,
  subType = 'deposit',
): Promise<void> {
  await addTransaction({ walletId, type: 'deposit', subType, amount, reason, reference });
}

export async function withdraw(
  walletId: string,
  amount: number,
  reason: string,
  reference?: string,
  subType = 'withdrawal',
): Promise<void> {
  const wallets = await getWallets();
  const wallet = wallets.find((item) => item.id === walletId);
  if (!wallet) return;
  if (amount > wallet.balance) {
    throw new Error(`رصيد المحفظة غير كافٍ. الرصيد: ${wallet.balance}، المطلوب: ${amount}`);
  }

  await addTransaction({ walletId, type: 'withdrawal', subType, amount, reason, reference });
}

export interface TransferOptions {
  /** Transfer fee charged on top of the moved amount (e.g. Vodafone Cash fee). */
  commission?: number;
  /** Name of the transfer provider, stored on the movement for reporting. */
  providerName?: string;
}

export async function transfer(fromId: string, toId: string, amount: number, reason: string, options: TransferOptions = {}): Promise<void> {
  const wallets = await getWallets();
  const fromWallet = wallets.find((wallet) => wallet.id === fromId);
  const toWallet = wallets.find((wallet) => wallet.id === toId);

  if (!fromWallet) throw new Error('المحفظة المحول منها غير موجودة');
  if (!toWallet) throw new Error('المحفظة المحول إليها غير موجودة');
  if (fromId === toId) {
    throw new Error('لا يمكن التحويل إلى نفس المحفظة');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('المبلغ يجب أن يكون أكبر من صفر');
  }
  const commission = Number.isFinite(options.commission) && (options.commission ?? 0) > 0
    ? Math.round((options.commission as number) * 100) / 100
    : 0;
  if (amount + commission > fromWallet.balance) {
    throw new Error(commission > 0
      ? `رصيد المحفظة المحول منها غير كافٍ (المطلوب ${amount + commission} شامل عمولة ${commission})`
      : 'رصيد المحفظة المحول منها غير كافٍ');
  }

  // مرجع موحّد لكل أرجل التحويل: بدون مرجع كان تقفيل الوردية يتعامل مع
  // كل حركة منفصلة ولا يمكن ربط أو عكس تحويل ناقص.
  const transferReference = `transfer:${crypto.randomUUID()}`;
  const posted: Array<{ walletId: string; type: TransactionType; amount: number; reason: string }> = [];
  try {
    await addTransaction({
      walletId: fromId,
      type: 'transfer_out',
      subType: 'transfer',
      amount,
      reason: `${reason} (تحويل إلى ${toWallet.name})`,
      relatedWalletId: toId,
      relatedWalletName: toWallet.name,
      reference: transferReference,
    });
    posted.push({ walletId: fromId, type: 'transfer_out', amount, reason: `إلغاء تحويل غير مكتمل: ${reason}` });

    await addTransaction({
      walletId: toId,
      type: 'transfer_in',
      subType: 'transfer',
      amount,
      reason: `${reason} (تحويل من ${fromWallet.name})`,
      relatedWalletId: fromId,
      relatedWalletName: fromWallet.name,
      reference: transferReference,
    });
  } catch (error) {
    // التحويل كان غير ذري: لو فشلت الرجل الثانية يبقى الخصم بلا إضافة.
    // نعكس ما تم تسجيله ثم نرمي الخطأ.
    for (const leg of posted) {
      try {
        await addTransaction({
          walletId: leg.walletId,
          type: leg.type === 'transfer_out' ? 'transfer_in' : 'transfer_out',
          subType: 'transfer_reversal',
          amount: leg.amount,
          reason: leg.reason,
          reference: transferReference,
        });
      } catch (rollbackError) {
        console.error('Failed to roll back transfer leg', rollbackError);
      }
    }
    throw error;
  }

  if (commission > 0) {
    await addTransaction({
      walletId: fromId,
      type: 'withdrawal',
      subType: 'transfer_commission',
      amount: commission,
      reason: `عمولة تحويل${options.providerName ? ` ${options.providerName}` : ''} (${reason})`,
      relatedWalletId: toId,
      relatedWalletName: toWallet.name,
      reference: transferReference,
    });
    // Bug: العمولة كانت بتتخصم من المحفظة المصدر بس ومفيش أي حركة مقابلة،
    // فكانت تختفي من إجمالي الأرصدة. لازم تتضاف للمحفظة الهدف زي عمولة
    // تحويلات نقطة البيع.
    await addTransaction({
      walletId: toId,
      type: 'transfer_in',
      subType: 'transfer_commission',
      amount: commission,
      reason: `عمولة تحويل${options.providerName ? ` ${options.providerName}` : ''} (${reason})`,
      relatedWalletId: fromId,
      relatedWalletName: fromWallet.name,
      reference: transferReference,
    });
  }
}

/**
 * Ensures a matching movement exists for a business document (expense, other
 * revenue, ...). Returns false when the movement was already posted so callers
 * never double-post.
 */
async function hasWalletMovement(reference: string, subType: string): Promise<boolean> {
  const transactions = await getTransactions();
  return transactions.some((transaction) => transaction.reference === reference && transaction.subType === subType);
}

/** Posts an expense as a cash withdrawal (once per expense id). */
export async function postExpenseMovement(
  expense: { id: string; description: string; amount: number },
): Promise<void> {
  if (await hasWalletMovement(expense.id, 'expense')) return;
  await recordDefaultWalletMovement(
    'withdrawal',
    expense.amount,
    `مصروف: ${expense.description}`,
    expense.id,
    'expense',
  );
}

/**
 * Posts a cash payment of a purchase invoice as a withdrawal from the cash
 * drawer (default wallet). Non-cash methods never touch the drawer. Deletion
 * reversals are handled by reversePurchaseInvoicePayments.
 */
export async function postPurchaseInvoicePayment(
  invoice: { id: string; invoiceNumber: string; supplierName: string; paymentMethod?: string },
  amount: number,
): Promise<boolean> {
  if (invoice.paymentMethod !== 'cash') return false;
  if (!Number.isFinite(amount) || amount <= 0) return false;
  return recordDefaultWalletMovement(
    'withdrawal',
    amount,
    `دفعة فاتورة شراء ${invoice.invoiceNumber} — ${invoice.supplierName}`,
    invoice.id,
    'purchase_payment',
  );
}
/** يعكس كل دفعات فاتورة شراء (المدفوعة الآن + الدفعات اللاحقة) عند حذف الفاتورة. */
export async function reversePurchaseInvoicePayments(
  invoice: { id: string; invoiceNumber: string; supplierName: string },
): Promise<void> {
  const transactions = await getTransactions();
  const paid = transactions
    .filter((t) => t.reference === invoice.id && t.subType === 'purchase_payment')
    .reduce((sum, t) => sum + t.amount, 0);
  const reversed = transactions
    .filter((t) => t.reference === invoice.id && t.subType === 'purchase_payment_reversal')
    .reduce((sum, t) => sum + t.amount, 0);
  const outstanding = paid - reversed;
  if (outstanding <= 0) return;
  await recordDefaultWalletMovement(
    'deposit',
    outstanding,
    `إلغاء دفعات فاتورة شراء ${invoice.invoiceNumber} — ${invoice.supplierName}`,
    invoice.id,
    'purchase_payment_reversal',
  );
}
export async function reverseExpenseMovement(
  expense: { id: string; description: string; amount: number },
): Promise<void> {
  if (!(await hasWalletMovement(expense.id, 'expense'))) return;
  if (await hasWalletMovement(expense.id, 'expense_reversal')) return;
  await recordDefaultWalletMovement(
    'deposit',
    expense.amount,
    `إلغاء مصروف: ${expense.description}`,
    expense.id,
    'expense_reversal',
  );
}

/**
 * Keeps the cash drawer in sync when an existing expense is edited: a larger
 * amount posts an extra withdrawal, a smaller one posts a deposit for the
 * difference (subType `expense_adjust`).
 */
export async function postExpenseAdjustment(
  before: { id: string; description: string; amount: number },
  after: { id: string; description: string; amount: number },
): Promise<void> {
  const diff = Math.round((after.amount - before.amount) * 100) / 100;
  if (!Number.isFinite(diff) || diff === 0) return;
  // تعديل مصروف لم يُسجَّل في الخزنة أصلًا (انقطع التسجيل) لا يصح أن يسحب
  // فرقًا وهميًا من الخزنة.
  if (!(await hasWalletMovement(before.id, 'expense'))) return;
  if (diff > 0) {
    await recordDefaultWalletMovement(
      'withdrawal',
      diff,
      `تعديل مصروف: ${after.description} (+${diff.toLocaleString()} ج.م)`,
      after.id,
      'expense_adjust',
    );
    return;
  }
  await recordDefaultWalletMovement(
    'deposit',
    Math.abs(diff),
    `تعديل مصروف: ${after.description} (-${Math.abs(diff).toLocaleString()} ج.م)`,
    after.id,
    'expense_adjust',
  );
}

/** Posts "other revenue" as a cash deposit (once per revenue id). */
export async function postOtherRevenueMovement(
  revenue: { id: string; description: string; amount: number },
): Promise<void> {
  if (await hasWalletMovement(revenue.id, 'other_revenue')) return;
  await recordDefaultWalletMovement(
    'deposit',
    revenue.amount,
    `إيراد آخر: ${revenue.description}`,
    revenue.id,
    'other_revenue',
  );
}

/**
 * Keeps the cash drawer in sync when an existing "other revenue" is edited:
 * a larger amount posts an extra deposit, a smaller one posts a withdrawal
 * for the difference (subType `other_revenue_adjust`). Skipped when no
 * deposit was ever posted for this revenue (e.g. auto repair revenue, which
 * is settled by the repair sync).
 */
export async function postOtherRevenueAdjustment(
  before: { id: string; description: string; amount: number },
  after: { id: string; description: string; amount: number },
): Promise<void> {
  if (!(await hasWalletMovement(after.id, 'other_revenue'))) return;
  const diff = Math.round((after.amount - before.amount) * 100) / 100;
  if (!Number.isFinite(diff) || diff === 0) return;
  if (diff > 0) {
    await recordDefaultWalletMovement(
      'deposit',
      diff,
      `تعديل إيراد آخر: ${after.description} (+${diff.toLocaleString()} ج.م)`,
      after.id,
      'other_revenue_adjust',
    );
    return;
  }
  await recordDefaultWalletMovement(
    'withdrawal',
    Math.abs(diff),
    `تعديل إيراد آخر: ${after.description} (-${Math.abs(diff).toLocaleString()} ج.م)`,
    after.id,
    'other_revenue_adjust',
  );
}
/** Reverses the wallet effect of an "other revenue" when it is deleted. */
export async function reverseOtherRevenueMovement(
  revenue: { id: string; description: string; amount: number },
): Promise<void> {
  if (!(await hasWalletMovement(revenue.id, 'other_revenue'))) return;
  if (await hasWalletMovement(revenue.id, 'other_revenue_reversal')) return;
  await recordDefaultWalletMovement(
    'withdrawal',
    revenue.amount,
    `إلغاء إيراد آخر: ${revenue.description}`,
    revenue.id,
    'other_revenue_reversal',
  );
}

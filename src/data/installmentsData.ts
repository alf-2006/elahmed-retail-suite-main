// ============================================================
// Installment Contracts - Data Layer
// ============================================================

import { independentTransactionError } from '@/domain/installmentTransaction';
import type { InstallmentContract, InstallmentPayment } from '@/domain/types';
import { buildPaymentNote } from '@/domain/installmentNotes';
import {
    applySettlementDiscountToSchedule,
  applyPaymentToSchedule,
  buildContractFromDraft,
  getDefaultFirstInstallmentDate,
  getPaymentsTotal,
  installmentDraftError,
  normalizeContract,
  type InstallmentDraftInput,
} from '@/domain/installments';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { STORAGE_KEYS } from '@/config';
import { toLocalDateKey } from '@/domain/dateKeys';

const KEY = STORAGE_KEYS.INSTALLMENTS;
const SEQUENCE_KEY = `${KEY}_sequence`;

/**
 * Returns the Electron bridge when the installments DB is reachable,
 * or null in the browser (localStorage) fallback path.
 */
function getElectronInstallmentsBridge(): NonNullable<typeof window.electron> | null {
  if (typeof window === 'undefined') return null;
  const electron = window.electron;
  return electron?.ipcRenderer ? electron : null;
}

function readContracts(): InstallmentContract[] {
  const electron = getElectronInstallmentsBridge();
  if (electron) {
    try {
      const contracts = electron.ipcRenderer.sendSync('db:installments:get');
      if (Array.isArray(contracts)) {
        return contracts as InstallmentContract[];
      }
    } catch {
      // Fall back to legacy storage below.
    }
  }

  return getStorageItem<InstallmentContract[]>(KEY, []);
}

export function getContracts(): InstallmentContract[] {
  return readContracts().map(normalizeContract);
}

export function saveContracts(contracts: InstallmentContract[]): void {
  const normalized = contracts.map(normalizeContract);

  const electron = getElectronInstallmentsBridge();
  if (electron) {
    // لا نكتب نسخة متصفح بديلة بعد فشل SQLite.
    const saved = electron.ipcRenderer.sendSync('db:installments:replaceAll', normalized);
    if (!Array.isArray(saved) || saved.length !== normalized.length || normalized.some(contract => !saved.some(row => row.id === contract.id))) {
      throw new Error('تعذر تأكيد حفظ العقد في SQLite');
    }
    return;
  }

  setStorageItem(KEY, normalized);
}

function getNextContractSequence(contracts: InstallmentContract[]): number {
  const storedSequence = getStorageItem<number>(SEQUENCE_KEY, 0);
  const scannedSequence = contracts.reduce((max, contract) => {
    const match = /^INS-(\d+)$/.exec(contract.contractNumber || '');
    const sequence = match ? Number(match[1]) : 0;
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
  }, 0);

  const nextSequence = Math.max(storedSequence, scannedSequence) + 1;
  setStorageItem(SEQUENCE_KEY, nextSequence);
  return nextSequence;
}

export function addContract(input: InstallmentDraftInput): InstallmentContract {
  const draftError = installmentDraftError(input);
  if (draftError) throw new Error(draftError);
  const all = getContracts();
  const referenceError = independentTransactionError(input, all, undefined, true);
  if (referenceError) throw new Error(referenceError);
  const nextSequence = getNextContractSequence(all);
  const contract = buildContractFromDraft(input, {
    id: crypto.randomUUID(),
    contractNumber: `INS-${nextSequence.toString().padStart(4, '0')}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  saveContracts([...all, contract]);
  return getElectronInstallmentsBridge() ? getContracts().find(item => item.id === contract.id) ?? contract : contract;
}

export function updateContract(id: string, updates: Partial<InstallmentContract>): InstallmentContract | null {
  const all = getContracts();
  const current = all.find((item) => item.id === id);
  if (!current) return null;
  const referenceError = independentTransactionError({ customFields: updates.customFields ?? current.customFields }, all, id);
  if (referenceError) throw new Error(referenceError);
  const originalReference = current.customFields?.find(field => field.id === 'independent-transaction-reference')?.value;
  if (originalReference && updates.customFields && !updates.customFields.some(field => field.id === 'independent-transaction-reference' && field.value === originalReference)) {
    throw new Error('لا يمكن تغيير مرجع المعاملة المستقلة بعد حفظ العقد');
  }

  const draftError = installmentDraftError({
    cashPrice: updates.cashPrice ?? current.cashPrice,
    installmentPrice: updates.installmentPrice ?? current.installmentPrice,
    downPayment: updates.downPayment ?? current.downPayment,
    months: updates.months ?? current.months,
  });
  if (draftError) throw new Error(draftError);
  const next = buildContractFromDraft(
    {
      contractType: updates.contractType ?? current.contractType,
      customerName: updates.customerName ?? current.customerName,
      customerId: updates.customerId ?? current.customerId,
      customerIdCard: updates.customerIdCard ?? current.customerIdCard,
      guarantorName: updates.guarantorName ?? current.guarantorName,
      guarantorIdCard: updates.guarantorIdCard ?? current.guarantorIdCard,
      guarantorPhone: updates.guarantorPhone ?? current.guarantorPhone,
      guarantorAddress: updates.guarantorAddress ?? current.guarantorAddress,
      customerPhone: updates.customerPhone ?? current.customerPhone,
      customerAddress: updates.customerAddress ?? current.customerAddress,
      productName: updates.productName ?? current.productName,
      productId: updates.productId ?? current.productId,
      transferType: updates.transferType ?? current.transferType,
      cashPrice: updates.cashPrice ?? current.cashPrice,
      installmentPrice: updates.installmentPrice ?? current.installmentPrice,
      downPayment: updates.downPayment ?? current.downPayment,
      months: updates.months ?? current.months,
      firstInstallmentDate: updates.firstInstallmentDate ?? current.firstInstallmentDate ?? getDefaultFirstInstallmentDate(),
      notes: updates.notes ?? current.notes,
      customFields: updates.customFields ?? current.customFields,
      schedule: updates.schedule ?? current.schedule,
    },
    {
      id: current.id,
      contractNumber: current.contractNumber,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    },
    updates.payments ?? current.payments,
  );

  saveContracts(all.map((item) => (item.id === id ? next : item)));
  return next;
}

export function addPaymentToContract(contractId: string, payment: Omit<InstallmentPayment, 'id' | 'allocations'>): InstallmentContract | null {
  const all = getContracts();
  const current = all.find((item) => item.id === contractId);
  if (!current) return null;

  // نقرأ العقد من التخزين ونفحص المتبقي الحقيقي: نافذة أخرى قد تكون سددت
  // بالفعل. القصّ الصامت كان يسجل دفعة كاملة في الخزنة مع متبقي صفر.
  const amount = Math.round(Number(payment.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('أدخل مبلغًا أكبر من صفر');
  if (amount > current.remaining + 0.005) {
    throw new Error(`المبلغ أكبر من المتبقي على العقد (${current.remaining.toLocaleString('en-US')} ج.م)`);
  }
  const allocation = applyPaymentToSchedule(current.schedule, amount);
  
  // FIX: Ensure audit notes perfectly match the mathematical FIFO allocation of the payment
  const paidMonths = allocation.allocations
    .map((a) => current.schedule.find((s) => s.id === a.scheduleItemId)?.month)
    .filter(Boolean)
    .join(' و ');
    
  const actualNote = buildPaymentNote(payment.note, paidMonths);

  const nextPayment: InstallmentPayment = {
    id: crypto.randomUUID(),
    amount,
    date: payment.date,
    note: actualNote,
    allocations: allocation.allocations,
  };

  const updated = normalizeContract({
    ...current,
    schedule: allocation.schedule,
    payments: [...current.payments, nextPayment],
    paidTotal: current.downPayment + getPaymentsTotal([...current.payments, nextPayment]),
    updatedAt: new Date().toISOString(),
  });

  saveContracts(all.map((item) => (item.id === contractId ? updated : item)));
  return updated;
}

export function deleteContract(id: string): void {
  saveContracts(getContracts().filter((contract) => contract.id !== id));
}

export function payInstallment(contractId: string, month: number, paymentAmount: number): InstallmentContract | null {
  return addPaymentToContract(contractId, {
    amount: paymentAmount,
    date: toLocalDateKey(new Date()),
    note: `دفعة للقسط رقم ${month}`,
  });
}

export function addPenaltyToInstallment(contractId: string, month: number, penaltyAmount: number): InstallmentContract | null {
  const all = getContracts();
  const current = all.find((item) => item.id === contractId);
  if (!current) return null;

  const schedule = current.schedule.map((item) =>
    item.month === month
      ? { ...item, penalty: Math.max(0, (item.penalty || 0) + penaltyAmount), paid: false }
      : item,
  );

  return updateContract(contractId, { schedule });
}

export function settleContractEarly(contractId: string, discount: number): InstallmentContract | null {
  const all = getContracts();
  const current = all.find((item) => item.id === contractId);
  if (!current) return null;

  // الخصم لا يتجاوز المتبقي، والجدول لازم يتخفض بقيمته قبل تسجيل الدفعة
  // وإلا العقد يتقفل و"المتبقي" يفضل مساوي للخصم (دين وهمي على العميل).
  const safeDiscount = Math.round(Math.min(Math.max(0, Number(discount) || 0), current.remaining) * 100) / 100;
  const finalAmount = Math.round((current.remaining - safeDiscount) * 100) / 100;
  const discountedSchedule = applySettlementDiscountToSchedule(current.schedule, safeDiscount);
  const updated = finalAmount > 0
    ? addPaymentToContract(contractId, {
        amount: finalAmount,
        date: toLocalDateKey(new Date()),
        note: `سداد مبكر بخصم ${safeDiscount}`,
      })
    : current;

  if (!updated) return null;

  const settled = normalizeContract({
    ...updated,
    schedule: discountedSchedule,
    settledEarly: true,
    settlementDiscount: safeDiscount,
    status: 'completed',
    updatedAt: new Date().toISOString(),
  });

  saveContracts(all.map((item) => (item.id === contractId ? settled : item)));
  return settled;
}

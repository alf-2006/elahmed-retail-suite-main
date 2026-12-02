import { MAX_MONEY_AMOUNT } from '@/domain/money';
import { INSTALLMENT_TEXT_LIMITS } from '@/domain/installmentParties';
import type {
  InstallmentContract,
  InstallmentCustomField,
  InstallmentDeliveryAccounting,
  InstallmentPayment,
  InstallmentScheduleItem,
} from '@/domain/types';

/** Upper bound for the number of installments in one contract (30 years). */
export const MAX_INSTALLMENT_MONTHS = 360;
/** Hard cap for schedule rows loaded from storage (protects the UI from a freeze). */
export const MAX_INSTALLMENT_SCHEDULE_ROWS = 600;

export interface InstallmentDraftInput {
  contractType?: 'product' | 'transfer' | 'car';
  customerName: string;
  customerId?: string;
  customerIdCard: string;
  guarantorName: string;
  guarantorIdCard: string;
  guarantorPhone?: string;
  guarantorAddress?: string;
  customerPhone: string;
  customerAddress: string;
  productName: string;
  productId?: string;
  transferType?: string;
  cashPrice: number;
  installmentPrice: number;
  downPayment: number;
  months: number;
  firstInstallmentDate?: string;
  notes?: string;
  customFields?: InstallmentCustomField[];
  schedule?: InstallmentScheduleItem[];
  deliveryAccounting?: InstallmentDeliveryAccounting;
}

function toCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value * 100) / 100);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** يحوّل yyyy-mm-dd إلى مكوّنات تاريخ محلية دون المرور بـ UTC. */
function parseDateParts(date: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? '').trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const probe = new Date(year, month, day);
    if (probe.getFullYear() !== year || probe.getMonth() !== month || probe.getDate() !== day) return null;
    return { year, month, day };
  }
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return null;
  return { year: parsed.getFullYear(), month: parsed.getMonth(), day: parsed.getDate() };
}

function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addMonths(date: string, offset: number): string {
  const parts = parseDateParts(date);
  // تاريخ فارغ أو غير صالح كان يخلي toISOString يرمي RangeError
  // فينهار كامل صفحة التقسيط.
  if (!parts) return '';
  // new Date('yyyy-mm-dd') بتتفسر UTC، ثم toISOString كانت ترجع اليوم السابق
  // في مصر (UTC+2/+3). كمان يوم 31 كان يتخطى فبراير بالكامل.
  const targetMonth = parts.month + offset;
  const daysInTargetMonth = new Date(parts.year, targetMonth + 1, 0).getDate();
  const day = Math.min(parts.day, daysInTargetMonth);
  const next = new Date(parts.year, targetMonth, day);
  if (Number.isNaN(next.getTime())) return '';
  return formatLocalDate(next);
}

export function getDefaultFirstInstallmentDate(): string {
  const today = new Date();
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const lastDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
  nextMonth.setDate(Math.min(today.getDate(), lastDay));
  return formatLocalDate(nextMonth);
}

export function getFinancedAmount(installmentPrice: number, downPayment: number): number {
  return toCurrency(Math.max(0, installmentPrice - downPayment));
}

export function generateInstallmentSchedule(total: number, months: number, firstInstallmentDate: string): InstallmentScheduleItem[] {
  const financed = toCurrency(Math.min(total, MAX_MONEY_AMOUNT));
  const safeMonths = Math.floor(months);
  if (!Number.isFinite(safeMonths) || safeMonths <= 0 || financed <= 0) return [];
  if (!firstInstallmentDate || !parseDateParts(firstInstallmentDate)) return [];
  months = Math.min(MAX_INSTALLMENT_MONTHS, safeMonths);

  const totalPiasters = Math.round(financed * 100);
  const base = Math.floor(totalPiasters / months);
  let remainder = totalPiasters - base * months;
  let runningRemaining = financed;

  return Array.from({ length: months }, (_, index) => {
    const rowTotal = base + (remainder > 0 ? 1 : 0);
    remainder = Math.max(0, remainder - 1);
    const amount = toCurrency(rowTotal / 100);
    runningRemaining = toCurrency(runningRemaining - amount);

    return {
      id: crypto.randomUUID(),
      month: index + 1,
      dueDate: addMonths(firstInstallmentDate, index),
      amount,
      paidAmount: 0,
      penalty: 0,
      paid: false,
      remainingAfter: runningRemaining,
      note: '',
    };
  });
}

export function normalizeSchedule(schedule: InstallmentScheduleItem[], financedAmount: number): InstallmentScheduleItem[] {
  let runningRemaining = toCurrency(financedAmount);

  return schedule.slice(0, MAX_INSTALLMENT_SCHEDULE_ROWS).map((item, index) => {
    const amount = toCurrency(item.amount);
    const penalty = toCurrency(item.penalty || 0);
    const paidAmount = toCurrency(item.paidAmount || 0);
    const totalDue = toCurrency(amount + penalty);
    runningRemaining = toCurrency(runningRemaining - amount);

    return {
      ...item,
      id: item.id || crypto.randomUUID(),
      month: index + 1,
      amount,
      penalty,
      paidAmount,
      paid: paidAmount >= totalDue && totalDue > 0,
      remainingAfter: Math.max(0, runningRemaining),
      note: item.note || '',
    };
  });
}

/** صف الجدول في شاشة التفاصيل: قيمة القسط، المدفوع، الرصيد بعد الدفعة، والحالة. */
export interface ScheduleTimelineRow extends InstallmentScheduleItem {
  totalDue: number;
  actualRemainingAfter: number;
  statusLabel: 'مدفوع' | 'متأخر' | 'مفتوح';
}

/**
 * الرصيد بعد الدفعة = المتبقي المخطط بعد خصم قيمة القسط كاملة (وليس المدفوع منه فقط)،
 * حتى لا يتوقف الرصيد عند الصفوف غير المسددة.
 */
export function buildContractScheduleTimeline(
  contract: Pick<InstallmentContract, 'schedule'>,
  today: string,
): ScheduleTimelineRow[] {
  let runningRemaining = contract.schedule.reduce((sum, item) => sum + item.amount + (item.penalty || 0), 0);
  return contract.schedule.map((item) => {
    const totalDue = toCurrency(item.amount + (item.penalty || 0));
    runningRemaining = Math.max(0, toCurrency(runningRemaining - totalDue));
    const outstanding = Math.max(0, toCurrency(totalDue - (item.paidAmount || 0)));
    return {
      ...item,
      totalDue,
      actualRemainingAfter: runningRemaining,
      statusLabel: outstanding <= 0 ? 'مدفوع' : item.dueDate < today ? 'متأخر' : 'مفتوح',
    };
  });
}

/**
 * يخصم مبلغ التسوية المبكرة من الأقساط المستحقة (الغرامات الأول ثم قيمة القسط).
 * لازم يطبق على الجدول قبل تسجيل الدفعة النهائية، وإلا المتبقي هيفضل مساوي
 * للخصم نفسه لأن المتبقي بيتحسب من مجموع الجدول ناقص المدفوعات.
 */
export function applySettlementDiscountToSchedule(
  schedule: InstallmentScheduleItem[],
  discount: number,
): InstallmentScheduleItem[] {
  let remaining = toCurrency(Math.max(0, discount));
  if (remaining <= 0) return schedule;
  return schedule.map((item) => {
    if (remaining <= 0) return item;
    const penalty = toCurrency(item.penalty || 0);
    const amount = toCurrency(item.amount);
    const paidAmount = toCurrency(item.paidAmount || 0);
    const outstanding = toCurrency(amount + penalty - paidAmount);
    if (outstanding <= 0) return item;
    const cut = toCurrency(Math.min(outstanding, remaining));
    remaining = toCurrency(remaining - cut);
    const penaltyCut = toCurrency(Math.min(penalty, cut));
    const amountCut = toCurrency(cut - penaltyCut);
    return {
      ...item,
      penalty: toCurrency(penalty - penaltyCut),
      amount: toCurrency(Math.max(0, amount - amountCut)),
    };
  });
}

export function getScheduleTotal(schedule: InstallmentScheduleItem[]): number {
  return toCurrency(schedule.reduce((sum, item) => sum + item.amount + (item.penalty || 0), 0));
}

export function getPaymentsTotal(payments: InstallmentPayment[]): number {
  return toCurrency(payments.reduce((sum, payment) => sum + payment.amount, 0));
}

/**
 * تعديل عقد فيه دفعات مسجلة بمبلغ أقل من المدفوع يضيّع فلوس العميل بصمت
 * (الجدول الجديد لا يستوعب الدفعات القديمة)، لذلك نمنع الحفظ ونوضح السبب.
 */
export function getContractEditPaymentConflict(
  financedAmount: number,
  recordedPaymentsTotal: number,
): string | null {
  if (recordedPaymentsTotal <= financedAmount + 0.01) return null;

  const paid = Math.round(recordedPaymentsTotal).toLocaleString('en-US');
  const financed = Math.round(financedAmount).toLocaleString('en-US');
  return `الدفعات المسجلة على العقد (${paid} ج.م) أكبر من المبلغ المتبقي الجديد بعد المقدم (${financed} ج.م). ارفع إجمالي الأجل أو قلّل المقدم، أو احذف الدفعات الزائدة أولًا.`;
}

export function resetSchedulePayments(schedule: InstallmentScheduleItem[]): InstallmentScheduleItem[] {
  return schedule.map((item) => ({
    ...item,
    paidAmount: 0,
    paid: false,
  }));
}

export function applyPaymentToSchedule(schedule: InstallmentScheduleItem[], amount: number) {
  let remainingPayment = toCurrency(amount);
  const allocations: NonNullable<InstallmentPayment['allocations']> = [];

  const updated = schedule.map((item) => {
    const totalDue = toCurrency(item.amount + (item.penalty || 0));
    const outstanding = toCurrency(totalDue - (item.paidAmount || 0));
    if (remainingPayment <= 0 || outstanding <= 0) {
      return { ...item, paid: (item.paidAmount || 0) >= totalDue && totalDue > 0 };
    }

    const applied = toCurrency(Math.min(outstanding, remainingPayment));
    remainingPayment = toCurrency(remainingPayment - applied);
    const paidAmount = toCurrency((item.paidAmount || 0) + applied);
    allocations.push({ scheduleItemId: item.id || '', amount: applied });

    return {
      ...item,
      paidAmount,
      paid: paidAmount >= totalDue && totalDue > 0,
    };
  });

  return {
    schedule: updated,
    allocations,
    appliedAmount: toCurrency(amount - remainingPayment),
    unappliedAmount: remainingPayment,
  };
}

export function replayPaymentsOnSchedule(
  schedule: InstallmentScheduleItem[],
  payments: InstallmentPayment[],
  financedAmount: number,
) {
  let projectedSchedule = normalizeSchedule(resetSchedulePayments(schedule), financedAmount);
  const projectedPayments = payments.map((payment) => {
    const allocation = applyPaymentToSchedule(projectedSchedule, payment.amount);
    projectedSchedule = allocation.schedule;

    return {
      ...payment,
      allocations: allocation.allocations,
    };
  });

  return {
    schedule: normalizeSchedule(projectedSchedule, financedAmount),
    payments: projectedPayments,
  };
}

export function normalizeContract(contract: InstallmentContract): InstallmentContract {
  const financedAmount = getFinancedAmount(contract.installmentPrice, contract.downPayment);
  const payments = contract.payments || [];
  const scheduleSeed = normalizeSchedule(contract.schedule || [], financedAmount);
  const projection = replayPaymentsOnSchedule(scheduleSeed, payments, financedAmount);
  const schedule = projection.schedule;
  const normalizedPayments = projection.payments;
  const totalDue = getScheduleTotal(schedule);
  const paymentsTotal = getPaymentsTotal(normalizedPayments);
  const paidTotal = toCurrency(contract.downPayment + paymentsTotal);
  const remaining = toCurrency(Math.max(0, totalDue - paymentsTotal));
  const monthlyInstallment = schedule.length > 0 ? toCurrency(totalDue / schedule.length) : 0;
  const today = formatLocalDate(new Date());
  const hasOverdue = remaining > 0 && schedule.some((item) => !item.paid && item.dueDate < today);

  return {
    ...contract,
    customerName: String(contract.customerName ?? '').trim().slice(0, INSTALLMENT_TEXT_LIMITS.customerName),
    customerIdCard: String(contract.customerIdCard ?? '').trim().slice(0, 20),
    customerPhone: String(contract.customerPhone ?? '').trim().slice(0, 25),
    customerAddress: String(contract.customerAddress ?? '').trim().slice(0, INSTALLMENT_TEXT_LIMITS.address),
    guarantorName: String(contract.guarantorName ?? '').trim().slice(0, INSTALLMENT_TEXT_LIMITS.guarantorName),
    guarantorIdCard: String(contract.guarantorIdCard ?? '').trim().slice(0, 20),
    guarantorPhone: String(contract.guarantorPhone ?? '').trim().slice(0, 25),
    guarantorAddress: String(contract.guarantorAddress ?? '').trim().slice(0, INSTALLMENT_TEXT_LIMITS.address),
    productName: String(contract.productName ?? '').trim().slice(0, INSTALLMENT_TEXT_LIMITS.productName),
    notes: String(contract.notes ?? '').trim().slice(0, INSTALLMENT_TEXT_LIMITS.notes),
    contractType: contract.contractType || 'product',
    firstInstallmentDate: contract.firstInstallmentDate || schedule[0]?.dueDate || getDefaultFirstInstallmentDate(),
    schedule,
    payments: normalizedPayments,
    paidTotal,
    remaining,
    monthlyInstallment,
    customFields: (contract.customFields || []).map((field) => ({
      ...field,
      label: String(field.label ?? '').slice(0, INSTALLMENT_TEXT_LIMITS.customFieldLabel),
      value: String(field.value ?? '').slice(0, INSTALLMENT_TEXT_LIMITS.customFieldValue),
    })),
    status: remaining === 0 ? 'completed' : hasOverdue ? 'overdue' : 'active',
  };
}

/** Returns an Arabic message when the draft amounts are out of range, otherwise null. */
export function installmentDraftError(input: Pick<InstallmentDraftInput, 'cashPrice' | 'installmentPrice' | 'downPayment' | 'months'>): string | null {
  const limit = MAX_MONEY_AMOUNT.toLocaleString('en-US');
  if (!Number.isFinite(input.installmentPrice) || input.installmentPrice <= 0) {
    return 'أدخل إجمالي الأجل';
  }
  if (input.installmentPrice > MAX_MONEY_AMOUNT) {
    return `إجمالي الأجل يتجاوز الحد الأقصى ${limit} ج.م`;
  }
  if (!Number.isFinite(input.cashPrice) || input.cashPrice < 0 || input.cashPrice > MAX_MONEY_AMOUNT) {
    return `السعر النقدي يجب أن يكون بين صفر و${limit} ج.م`;
  }
  if (!Number.isFinite(input.downPayment) || input.downPayment < 0 || input.downPayment > input.installmentPrice) {
    return 'المقدم يجب أن يكون بين صفر وإجمالي الأجل';
  }
  if (!Number.isFinite(input.months) || input.months < 1 || !Number.isInteger(input.months)) {
    return 'عدد الأشهر يجب أن يكون عدداً صحيحاً أكبر من صفر';
  }
  if (input.months > MAX_INSTALLMENT_MONTHS) {
    return `الحد الأقصى لعدد الأشهر ${MAX_INSTALLMENT_MONTHS}`;
  }
  return null;
}

export function buildContractFromDraft(
  input: InstallmentDraftInput,
  meta: Pick<InstallmentContract, 'id' | 'contractNumber' | 'createdAt' | 'updatedAt'>,
  existingPayments: InstallmentPayment[] = [],
): InstallmentContract {
  const firstInstallmentDate = input.firstInstallmentDate || getDefaultFirstInstallmentDate();
  const financedAmount = getFinancedAmount(input.installmentPrice, input.downPayment);
  const draftSchedule = input.schedule?.length
    ? input.schedule
    : generateInstallmentSchedule(financedAmount, input.months, firstInstallmentDate);

  const scheduleSeed = normalizeSchedule(draftSchedule, financedAmount);
  const projection = replayPaymentsOnSchedule(scheduleSeed, existingPayments, financedAmount);
  const schedule = projection.schedule;
  const payments = projection.payments;
  const totalDue = getScheduleTotal(schedule);
  const paymentsTotal = getPaymentsTotal(payments);
  const paidTotal = toCurrency(input.downPayment + paymentsTotal);
  const remaining = toCurrency(Math.max(0, totalDue - paymentsTotal));

  return normalizeContract({
    ...meta,
    contractType: input.contractType || 'product',
    customerName: input.customerName,
    customerId: input.customerId,
    customerIdCard: input.customerIdCard,
    guarantorName: input.guarantorName,
    guarantorIdCard: input.guarantorIdCard,
    guarantorPhone: input.guarantorPhone || '',
    guarantorAddress: input.guarantorAddress || '',
    customerPhone: input.customerPhone,
    customerAddress: input.customerAddress,
    productName: input.productName,
    productId: input.productId,
    transferType: input.transferType,
    cashPrice: toCurrency(input.cashPrice),
    installmentPrice: toCurrency(input.installmentPrice),
    downPayment: toCurrency(input.downPayment),
    months: Math.max(1, input.months),
    monthlyInstallment: schedule.length > 0 ? toCurrency(totalDue / schedule.length) : 0,
    firstInstallmentDate,
    schedule,
    payments,
    paidTotal,
    remaining,
    notes: input.notes || '',
    customFields: input.customFields || [],
    deliveryAccounting: input.deliveryAccounting,
    status: remaining === 0 ? 'completed' : 'active',
    settledEarly: false,
    settlementDiscount: 0,
  });
}

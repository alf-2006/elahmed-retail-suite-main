import type { InstallmentContract, InstallmentPayment } from '@/domain/types';

export interface InstallmentAccounting {
  /** Merchandise selling price recognized once at physical delivery. */
  merchandiseSellingPrice: number;
  /** Principal receivable before actual cash down payment. */
  principalReceivable: number;
  /** Financing interest kept separate from merchandise revenue. */
  financingInterest: number;
  /** Total contractual amount still scheduled after the down payment. */
  scheduledReceivable: number;
  /** Cash actually received, from the down payment and recorded payments. */
  actualCashReceived: number;
  /** Principal still outstanding after actual cash receipts, capped at zero. */
  principalOutstanding: number;
  /** Financing interest still outstanding after principal has been collected. */
  financingInterestOutstanding: number;
  /** True only for newly-created product contracts with an explicit delivery issue. */
  isDeliveredProduct: boolean;
  /** Legacy records intentionally remain outside the merchandise ledger. */
  isLegacyUnpostedContract: boolean;
}

function money(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100) / 100) : 0;
}

function paymentsTotal(payments: InstallmentPayment[] | undefined): number {
  return money((payments ?? []).reduce((total, payment) => total + money(payment.amount), 0));
}

/**
 * Builds the accounting view without mutating or retroactively upgrading a contract.
 * New product contracts are marked with `deliveryAccounting`; old contracts without
 * that marker continue to be reported only as installment records.
 */
export function getInstallmentAccounting(contract: Pick<InstallmentContract,
  'contractType' | 'cashPrice' | 'installmentPrice' | 'downPayment' | 'payments' | 'deliveryAccounting'>): InstallmentAccounting {
  const actualCashReceived = money(contract.downPayment) + paymentsTotal(contract.payments);
  const isDeliveredProduct = contract.contractType === 'product' && contract.deliveryAccounting?.stockIssueStatus === 'issued';
  const isLegacyUnpostedContract = !contract.deliveryAccounting;

  if (!isDeliveredProduct) {
    return {
      merchandiseSellingPrice: 0,
      principalReceivable: 0,
      financingInterest: 0,
      scheduledReceivable: money(contract.installmentPrice) - money(contract.downPayment),
      actualCashReceived,
      principalOutstanding: 0,
      financingInterestOutstanding: 0,
      isDeliveredProduct: false,
      isLegacyUnpostedContract,
    };
  }

  const merchandiseSellingPrice = money(contract.deliveryAccounting?.merchandiseSellingPrice ?? contract.cashPrice);
  const principalReceivable = money(Math.max(0, merchandiseSellingPrice - money(contract.downPayment)));
  const financingInterest = money(Math.max(0, money(contract.installmentPrice) - merchandiseSellingPrice));
  const scheduledReceivable = money(Math.max(0, money(contract.installmentPrice) - money(contract.downPayment)));
  const cashAfterDownPayment = paymentsTotal(contract.payments);
  const principalPaidByCollections = Math.min(principalReceivable, cashAfterDownPayment);
  const principalOutstanding = money(Math.max(0, principalReceivable - principalPaidByCollections));
  const interestPaid = Math.max(0, cashAfterDownPayment - principalReceivable);
  const financingInterestOutstanding = money(Math.max(0, financingInterest - interestPaid));

  return {
    merchandiseSellingPrice,
    principalReceivable,
    financingInterest,
    scheduledReceivable,
    actualCashReceived,
    principalOutstanding,
    financingInterestOutstanding,
    isDeliveredProduct: true,
    isLegacyUnpostedContract: false,
  };
}

export function installmentReturnError(contract: Pick<InstallmentContract, 'contractNumber' | 'downPayment' | 'payments'>): string | null {
  const actualCashReceived = money(contract.downPayment) + paymentsTotal(contract.payments);
  if (actualCashReceived > 0) {
    return `لا يمكن إرجاع عقد ${contract.contractNumber} تلقائيًا بعد تحصيل ${actualCashReceived.toLocaleString('ar-EG')} ج.م. يلزم تسوية وإرجاع موثّق بإشراف مسؤول حتى لا يتم رد مبلغ أكبر من المقبوض فعليًا.`;
  }
  return null;
}

export function installmentReceiptTotal(contract: Pick<InstallmentContract, 'downPayment' | 'payments'>): number {
  return money(contract.downPayment) + paymentsTotal(contract.payments);
}

export interface InstallmentLedgerSummary {
  deliveredMerchandiseSales: number;
  fifoCogs: number;
  financingInterest: number;
  principalOutstanding: number;
  financingInterestOutstanding: number;
  actualCashReceived: number;
  legacyContractCount: number;
}

/** Report/store projection; legacy contracts are counted but not retroactively recognized. */
export function summarizeInstallmentLedger(contracts: InstallmentContract[]): InstallmentLedgerSummary {
  return contracts.reduce<InstallmentLedgerSummary>((summary, contract) => {
    const accounting = getInstallmentAccounting(contract);
    if (!accounting.isDeliveredProduct) {
      summary.legacyContractCount += 1;
      return summary;
    }
    summary.deliveredMerchandiseSales = money(summary.deliveredMerchandiseSales + accounting.merchandiseSellingPrice);
    summary.fifoCogs = money(summary.fifoCogs + money(contract.deliveryAccounting?.fifoCost));
    summary.financingInterest = money(summary.financingInterest + accounting.financingInterest);
    summary.principalOutstanding = money(summary.principalOutstanding + accounting.principalOutstanding);
    summary.financingInterestOutstanding = money(summary.financingInterestOutstanding + accounting.financingInterestOutstanding);
    summary.actualCashReceived = money(summary.actualCashReceived + accounting.actualCashReceived);
    return summary;
  }, {
    deliveredMerchandiseSales: 0,
    fifoCogs: 0,
    financingInterest: 0,
    principalOutstanding: 0,
    financingInterestOutstanding: 0,
    actualCashReceived: 0,
    legacyContractCount: 0,
  });
}

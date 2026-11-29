// ============================================================
// ELAHMED RETAIL OS — Installment contract audit
// ------------------------------------------------------------
// Creating, editing or deleting an installment contract moves
// stock and money, but it used to leave no trace in the activity
// log. These helpers build the audit entries.
// ============================================================
import { AuditEntry, InstallmentContract } from './types';
import { createAuditEntry } from './audit';

export interface InstallmentAuditSnapshot {
  contractNumber: string;
  contractType: string;
  customerName: string;
  productName: string;
  installmentPrice: number;
  downPayment: number;
  paidTotal: number;
  remaining: number;
  months: number;
}

export function toInstallmentAuditSnapshot(contract: InstallmentContract | null | undefined): InstallmentAuditSnapshot | null {
  if (!contract) return null;
  return {
    contractNumber: contract.contractNumber,
    contractType: contract.contractType ?? 'product',
    customerName: contract.customerName,
    productName: contract.productName,
    installmentPrice: contract.installmentPrice,
    downPayment: contract.downPayment,
    paidTotal: contract.paidTotal,
    remaining: contract.remaining,
    months: contract.months,
  };
}

export function createInstallmentCreatedAudit(actorId: string, contract: InstallmentContract): AuditEntry {
  return createAuditEntry(actorId, 'installment_contract_created', 'installment_contract', contract.id, null, {
    ...toInstallmentAuditSnapshot(contract),
  });
}

export function createInstallmentUpdatedAudit(
  actorId: string,
  before: InstallmentContract,
  after: InstallmentContract,
): AuditEntry {
  return createAuditEntry(
    actorId,
    'installment_contract_updated',
    'installment_contract',
    after.id,
    { ...toInstallmentAuditSnapshot(before) },
    { ...toInstallmentAuditSnapshot(after) },
  );
}

export function createInstallmentDeletedAudit(
  actorId: string,
  contract: InstallmentContract,
  reversedAmount: number,
): AuditEntry {
  return createAuditEntry(actorId, 'installment_contract_deleted', 'installment_contract', contract.id, {
    ...toInstallmentAuditSnapshot(contract),
    reversedWalletAmount: reversedAmount,
  }, null);
}

// ============================================================
// ELAHMED RETAIL OS — Audit Domain Logic
// Immutable audit log creation — logs CANNOT be deleted
// ============================================================

import { AuditAction, AuditEntry } from './types';
import { currentMachineId } from './machineIdentity';

/** Create an immutable audit log entry */
export function createAuditEntry(
  userId: string,
  action: AuditAction,
  entityType: string,
  entityId: string,
  beforeState: Record<string, unknown> | null = null,
  afterState: Record<string, unknown> | null = null
): AuditEntry {
  return {
    id: crypto.randomUUID(),
    userId,
    action,
    entityType,
    entityId,
    beforeState,
    afterState,
    machineId: currentMachineId(),
    timestamp: new Date().toISOString(),
  };
}

/** Create a price change audit with before/after snapshots */
export function createPriceChangeAudit(
  userId: string,
  productId: string,
  oldCost: number,
  newCost: number,
  oldSelling: number,
  newSelling: number
): AuditEntry {
  return createAuditEntry(
    userId,
    'price_changed',
    'product',
    productId,
    { costPrice: oldCost, sellingPrice: oldSelling },
    { costPrice: newCost, sellingPrice: newSelling }
  );
}

/** Create a void audit — void reason is mandatory */
export function createVoidAudit(
  userId: string,
  saleId: string,
  reason: string
): AuditEntry {
  if (!reason || reason.trim().length === 0) {
    throw new Error('Void reason is mandatory');
  }
  return createAuditEntry(
    userId,
    'sale_voided',
    'sale',
    saleId,
    null,
    { reason: reason.trim() }
  );
}

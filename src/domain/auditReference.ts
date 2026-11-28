// ============================================================
// ELAHMED RETAIL OS — Readable audit-log references
// ------------------------------------------------------------
// The activity log used to print the raw entity UUID (e.g. the
// invoice id) which is meaningless to shop staff. This helper
// resolves the entity id to a human reference: the invoice number
// for sales, the user's full name for user events, etc.
// ============================================================
import { AuditEntry } from './types';

export interface AuditRefLookup {
  sales?: Array<{ id: string; invoiceNumber?: string }>;
  users?: Array<{ id: string; fullName?: string; username?: string }>;
}

/** Readable reference for an audit entry, falling back to the raw id. */
export function resolveAuditReference(
  entry: Pick<AuditEntry, 'entityType' | 'entityId' | 'beforeState' | 'afterState'>,
  lookup: AuditRefLookup = {}
): string {
  const id = entry.entityId;
  if (!id) return '—';
  const type = (entry.entityType || '').toLowerCase();

  if (type === 'sale') {
    const sale = lookup.sales?.find((s) => s.id === id);
    if (sale?.invoiceNumber) return sale.invoiceNumber;
  }

  if (type === 'user') {
    const user = lookup.users?.find((u) => u.id === id);
    if (user) {
      return user.username ? `${user.fullName ?? ''} (@${user.username})`.trim() : (user.fullName ?? id);
    }
    const snap = (entry.afterState ?? entry.beforeState) as Record<string, unknown> | null | undefined;
    if (snap && typeof snap.fullName === 'string' && snap.fullName) {
      return snap.username ? `${snap.fullName} (@${String(snap.username)})` : snap.fullName;
    }
  }

  return id;
}

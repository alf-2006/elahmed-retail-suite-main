import { describe, expect, it } from 'vitest';
import { resolveAuditReference } from '@/domain/auditReference';
import type { AuditEntry } from '@/domain/types';

const base: Omit<AuditEntry, 'entityType' | 'entityId' | 'beforeState' | 'afterState'> = {
  id: 'a1',
  userId: 'u1',
  action: 'sale_completed',
  timestamp: '2026-11-28T20:00:00.000Z',
  machineId: 'test-machine',
};

describe('resolveAuditReference', () => {
  it('maps a sale id to its invoice number', () => {
    const entry = { ...base, entityType: 'sale', entityId: 'sale-123', beforeState: null, afterState: null };
    expect(resolveAuditReference(entry, { sales: [{ id: 'sale-123', invoiceNumber: 'SAL-000012' }] })).toBe('SAL-000012');
  });

  it('falls back to the raw id when the sale is unknown', () => {
    const entry = { ...base, entityType: 'sale', entityId: 'sale-999', beforeState: null, afterState: null };
    expect(resolveAuditReference(entry, { sales: [] })).toBe('sale-999');
  });

  it('resolves a user id to name and username', () => {
    const entry = { ...base, entityType: 'user', entityId: 'u2', beforeState: null, afterState: null };
    expect(resolveAuditReference(entry, { users: [{ id: 'u2', fullName: 'محمد كاشير', username: 'cashier' }] }))
      .toBe('محمد كاشير (@cashier)');
  });

  it('uses the deleted user snapshot when the user no longer exists', () => {
    const entry = {
      ...base,
      entityType: 'user',
      entityId: 'gone',
      beforeState: { fullName: 'موظف تجربة', username: 'test_emp' } as Record<string, unknown>,
      afterState: null,
    };
    expect(resolveAuditReference(entry, { users: [] })).toBe('موظف تجربة (@test_emp)');
  });
});

import { describe, expect, it } from 'vitest';
import {
  auditActionLabel,
  auditEntityLabel,
  createUserCreatedAudit,
  createUserDeletedAudit,
  createUserStatusAudit,
  createUserUpdatedAudit,
  toUserAuditSnapshot,
} from '@/domain/userAudit';

const baseUser = {
  id: 'u1',
  username: 'cashier',
  password: 'super-secret-hash',
  salt: 'pepper',
  fullName: 'محمد كاشير',
  role: 'user' as const,
  permissions: ['pos', 'sales'],
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('user audit helpers', () => {
  it('never leaks the password or the salt into the snapshot', () => {
    const snapshot = toUserAuditSnapshot(baseUser);
    expect(snapshot).toEqual({
      username: 'cashier',
      fullName: 'محمد كاشير',
      role: 'user',
      permissions: ['pos', 'sales'],
      active: true,
    });
    expect(JSON.stringify(snapshot)).not.toContain('super-secret-hash');
    expect(JSON.stringify(snapshot)).not.toContain('pepper');
  });

  it('builds a creation entry with no before-state', () => {
    const entry = createUserCreatedAudit('admin', 'u1', baseUser);
    expect(entry.action).toBe('user_created');
    expect(entry.entityType).toBe('user');
    expect(entry.entityId).toBe('u1');
    expect(entry.beforeState).toBeNull();
    expect(entry.afterState?.username).toBe('cashier');
    expect(JSON.stringify(entry)).not.toContain('super-secret-hash');
  });

  it('keeps before/after snapshots on update', () => {
    const after = { ...baseUser, permissions: ['pos'], active: false };
    const entry = createUserUpdatedAudit('admin', 'u1', baseUser, after);
    expect(entry.action).toBe('user_updated');
    expect(entry.beforeState).toEqual({
      username: 'cashier',
      fullName: 'محمد كاشير',
      role: 'user',
      permissions: ['pos', 'sales'],
      active: true,
    });
    expect(entry.afterState).toEqual({
      username: 'cashier',
      fullName: 'محمد كاشير',
      role: 'user',
      permissions: ['pos'],
      active: false,
    });
  });

  it('records the previous state when toggling the account', () => {
    const disabled = { ...baseUser, active: false };
    const entry = createUserStatusAudit('admin', 'u1', disabled);
    expect(entry.action).toBe('user_status_changed');
    expect(entry.beforeState?.active).toBe(true);
    expect(entry.afterState?.active).toBe(false);
  });

  it('records the deleted user as a before-state', () => {
    const entry = createUserDeletedAudit('admin', 'u1', baseUser);
    expect(entry.action).toBe('user_deleted');
    expect(entry.beforeState?.username).toBe('cashier');
    expect(entry.afterState).toBeNull();
  });

  it('translates every user action and falls back to the raw key', () => {
    expect(auditActionLabel('user_created')).toBe('إضافة مستخدم');
    expect(auditActionLabel('user_status_changed')).toBe('تفعيل / تعطيل مستخدم');
    expect(auditActionLabel('return_processed')).toBe('معالجة مرتجع');
    expect(auditActionLabel('sale_refunded')).toBe('sale_refunded');
  });

  it('translates entity types case-insensitively', () => {
    expect(auditEntityLabel('SALE')).toBe('فاتورة');
    expect(auditEntityLabel('user')).toBe('مستخدم');
    expect(auditEntityLabel('unknown_entity')).toBe('unknown_entity');
  });
});

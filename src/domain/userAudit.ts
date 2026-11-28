// ============================================================
// ELAHMED RETAIL OS — User management audit
// ------------------------------------------------------------
// Creating, editing, disabling or deleting a user is a security
// sensitive action, but it used to leave no trace in the activity
// log. These helpers build the audit entries; the snapshots never
// contain the password or the salt.
// ============================================================
import { AuditAction, AuditEntry } from './types';
import { createAuditEntry } from './audit';

export interface UserAuditSnapshot {
  username: string;
  fullName: string;
  role: string;
  permissions: string[];
  active: boolean;
}

export interface UserLike {
  username: string;
  fullName: string;
  role: string;
  permissions: string[];
  active: boolean;
}

/** Password-free snapshot of a user, safe to keep in the audit log. */
export function toUserAuditSnapshot(user: UserLike | null | undefined): UserAuditSnapshot | null {
  if (!user) return null;
  return {
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    permissions: [...(user.permissions ?? [])].sort(),
    active: Boolean(user.active),
  };
}

export function createUserCreatedAudit(
  actorId: string,
  userId: string,
  user: UserLike
): AuditEntry {
  return createAuditEntry(actorId, 'user_created', 'user', userId, null, {
    ...toUserAuditSnapshot(user),
  });
}

export function createUserUpdatedAudit(
  actorId: string,
  userId: string,
  before: UserLike,
  after: UserLike
): AuditEntry {
  return createAuditEntry(
    actorId,
    'user_updated',
    'user',
    userId,
    { ...toUserAuditSnapshot(before) },
    { ...toUserAuditSnapshot(after) }
  );
}

export function createUserStatusAudit(
  actorId: string,
  userId: string,
  user: UserLike
): AuditEntry {
  return createAuditEntry(
    actorId,
    'user_status_changed',
    'user',
    userId,
    { ...toUserAuditSnapshot({ ...user, active: !user.active }) },
    { ...toUserAuditSnapshot(user) }
  );
}

export function createUserDeletedAudit(
  actorId: string,
  userId: string,
  user: UserLike
): AuditEntry {
  return createAuditEntry(actorId, 'user_deleted', 'user', userId, {
    ...toUserAuditSnapshot(user),
  }, null);
}

const ACTION_LABELS: Partial<Record<AuditAction, string>> = {
  product_created: 'إضافة منتج',
  product_updated: 'تعديل منتج',
  product_deleted: 'حذف منتج',
  price_changed: 'تغيير السعر',
  sale_completed: 'عملية بيع',
  sale_voided: 'إلغاء بيع',
  stock_adjusted: 'تعديل مخزون',
  return_processed: 'معالجة مرتجع',
  discount_applied: 'تطبيق خصم',
  settings_changed: 'تغيير إعدادات',
  user_login: 'تسجيل دخول',
  user_logout: 'تسجيل خروج',
  user_created: 'إضافة مستخدم',
  user_updated: 'تعديل مستخدم',
  user_deleted: 'حذف مستخدم',
  user_status_changed: 'تفعيل / تعطيل مستخدم',
  installment_contract_created: 'إنشاء عقد تقسيط',
  installment_contract_updated: 'تعديل عقد تقسيط',
  installment_contract_deleted: 'حذف عقد تقسيط',
};

const ENTITY_LABELS: Record<string, string> = {
  sale: 'فاتورة',
  product: 'منتج',
  user: 'مستخدم',
  customer: 'عميل',
  supplier: 'مورّد',
  expense: 'مصروف',
  settings: 'إعدادات',
  wallet: 'خزنة',
  installment_contract: 'عقد تقسيط',
};

/** Arabic label for the audited entity type; unknown types fall back to the raw key. */
export function auditEntityLabel(entityType: string): string {
  return ENTITY_LABELS[entityType.toLowerCase()] ?? entityType;
}

/** Arabic label for an audit action; unknown actions fall back to the raw key. */
export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action as AuditAction] ?? action;
}

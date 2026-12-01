// ============================================================
// Backup permissions — حماية من تصعيد الصلاحيات أثناء الاستعادة
// ============================================================
/**
 * هل ملف النسخة ده فيه حسابات مستخدمين؟
 * بيدعم صيغة localStorage الأصلية (`gx_users`) وصيغة الـ manifest (`users`).
 */
export function backupContainsUsers(parsed: unknown): boolean {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const record = parsed as Record<string, unknown>;
    return Object.prototype.hasOwnProperty.call(record, 'gx_users')
        || Object.prototype.hasOwnProperty.call(record, 'users');
}

/**
 * استعادة نسخة فيها مستخدمين بتسمح بتكوين حساب مالك جديد، فبتحتاج صلاحية
 * «المستخدمين». لو الملف مش فيه مستخدمين، الاستعادة مسموحة بصلاحية الإعدادات.
 */
export function canRestoreBackup(parsed: unknown, hasUsersPermission: boolean): boolean {
    return !backupContainsUsers(parsed) || hasUsersPermission;
}

export const RESTORE_USERS_DENIED_MESSAGE =
    'النسخة تحتوي على حسابات المستخدمين، واستعادتها تحتاج صلاحية «المستخدمين» لمنع تصعيد الصلاحيات. اطلب من المالك تنفيذها.';

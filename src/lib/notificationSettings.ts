// ============================================================
// Notification settings — shared reader for the toggles in
// Settings → Notifications. Previously these toggles were saved but
// never read, so turning alerts off had no effect.
// ============================================================
import { STORAGE_KEYS } from '@/config';

export interface NotificationSettings {
  enabled: boolean;
  sounds: boolean;
  reminders: boolean;
  salesAlerts: boolean;
  inventoryAlerts: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  sounds: true,
  reminders: true,
  salesAlerts: true,
  inventoryAlerts: true,
};

export function loadNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_SETTINGS);
    const parsed = raw ? JSON.parse(raw) : {};
    return { ...DEFAULT_NOTIFICATION_SETTINGS, ...(parsed ?? {}) };
  } catch {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
}

export interface DraftLike {
  source: string;
}

/**
 * Drops notification drafts that the user turned off.
 * - inventory / optimization drafts belong to "تنبيهات المخزون"
 * - sales drafts belong to "تنبيهات المبيعات"
 * - maintenance drafts belong to "تنبيهات التذكيرات"
 */
export function filterDraftsBySettings<T extends DraftLike>(
  drafts: T[],
  settings: NotificationSettings = loadNotificationSettings(),
): T[] {
  if (!settings.enabled) return [];
  return drafts.filter((draft) => {
    if (draft.source === 'inventory' || draft.source === 'optimization') return settings.inventoryAlerts;
    if (draft.source === 'sales') return settings.salesAlerts;
    if (draft.source === 'maintenance') return settings.reminders;
    return true;
  });
}

/**
 * Sounds are controlled from Settings → Notifications. Older builds stored a
 * separate app_sounds flag, so fall back to it when the new setting is absent.
 */
export function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.sounds === 'boolean') return parsed.sounds;
    }
  } catch {
    // Ignore malformed settings and fall back to the legacy flag.
  }
  return localStorage.getItem('app_sounds') !== 'off';
}

/** Which permission pages are allowed to see the smart notification bell. */
export const AI_NOTIFICATION_PERMISSIONS = ['dashboard', 'sales', 'inventory', 'maintenance'] as const;

/** The bell leaks stock/sales alerts, so only users with related pages may see it. */
export function canViewAiNotifications(hasPermission: (perm: string) => boolean): boolean {
  return AI_NOTIFICATION_PERMISSIONS.some((perm) => hasPermission(perm));
}

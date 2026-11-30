import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_NOTIFICATION_SETTINGS, canViewAiNotifications, filterDraftsBySettings, isSoundEnabled, loadNotificationSettings } from '@/lib/notificationSettings';
import { STORAGE_KEYS } from '@/config';

const drafts = [
  { source: 'inventory', title: 'low stock' },
  { source: 'optimization', title: 'slow moving' },
  { source: 'sales', title: 'demand' },
  { source: 'maintenance', title: 'repair' },
];

describe('notification settings', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to everything enabled when nothing is stored', () => {
    expect(loadNotificationSettings()).toEqual(DEFAULT_NOTIFICATION_SETTINGS);
  });

  it('returns no drafts when notifications are disabled', () => {
    expect(filterDraftsBySettings(drafts, { ...DEFAULT_NOTIFICATION_SETTINGS, enabled: false })).toHaveLength(0);
  });

  it('drops inventory drafts when inventory alerts are off', () => {
    const result = filterDraftsBySettings(drafts, { ...DEFAULT_NOTIFICATION_SETTINGS, inventoryAlerts: false });
    expect(result.map((d) => d.source)).toEqual(['sales', 'maintenance']);
  });

  it('drops sales and reminder drafts when those toggles are off', () => {
    const result = filterDraftsBySettings(drafts, {
      ...DEFAULT_NOTIFICATION_SETTINGS, salesAlerts: false, reminders: false,
    });
    expect(result.map((d) => d.source)).toEqual(['inventory', 'optimization']);
  });

  it('reads the toggles saved from the settings page', () => {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_SETTINGS, JSON.stringify({ salesAlerts: false }));
    const settings = loadNotificationSettings();
    expect(settings.salesAlerts).toBe(false);
    expect(settings.inventoryAlerts).toBe(true);
  });
});

describe('isSoundEnabled', () => {
  it('follows the notifications settings toggle', () => {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_SETTINGS, JSON.stringify({ sounds: false }));
    expect(isSoundEnabled()).toBe(false);
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_SETTINGS, JSON.stringify({ sounds: true }));
    expect(isSoundEnabled()).toBe(true);
  });
  it('falls back to the legacy app_sounds flag when the setting is missing', () => {
    localStorage.clear();
    expect(isSoundEnabled()).toBe(true);
    localStorage.setItem('app_sounds', 'off');
    expect(isSoundEnabled()).toBe(false);
  });
});

describe('canViewAiNotifications', () => {
  it('hides the bell for users without related permissions', () => {
    expect(canViewAiNotifications(() => false)).toBe(false);
  });
  it('shows the bell for dashboard, sales, inventory or maintenance access', () => {
    for (const perm of ['dashboard', 'sales', 'inventory', 'maintenance']) {
      expect(canViewAiNotifications((p) => p === perm)).toBe(true);
    }
    expect(canViewAiNotifications((p) => p === 'pos')).toBe(false);
  });
});

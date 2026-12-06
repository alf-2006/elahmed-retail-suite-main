import { expect, test } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

test.describe('backup restore defensive regression (UI rerun)', () => {
  test('rejects malformed upload, then fully replaces business data while preserving settings', async ({ page }) => {
    await seedApp(page);
    await loginAsOwner(page);

    await page.evaluate(() => {
      localStorage.setItem('gx_sales_v2', JSON.stringify([{ id: 'ui-old-sale', total: 10 }]));
      localStorage.setItem('gx_customers', JSON.stringify([{ id: 'ui-stale-customer' }]));
      localStorage.setItem('gx_backup_settings', JSON.stringify({ autoBackupEnabled: true, intervalHours: 6, lastBackupDate: null }));
    });

    await page.goto('/settings');
    await page.getByText('النسخ الاحتياطي', { exact: true }).first().click();
    const fileInput = page.locator('input[type="file"]').first();

    await fileInput.setInputFiles({
      name: 'malformed.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{not-json'),
    });
    await expect(page.getByText(/غير صالح أو تالف|ملف النسخة غير سليم/).first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('gx_customers'))).toContain('ui-stale-customer');

    const fullNativeBackup = await page.evaluate(() => {
      const excluded = new Set([
        'gx_recovery_code_v1',
        'gx_default_owner_password',
        'gx_auth_token',
        'gx_auth_user',
        'gx_session_version',
        'gx_session_ts',
      ]);
      const backup: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || excluded.has(key)) continue;
        if (key.startsWith('gx_') || key.startsWith('elahmed') || key === 'categories' || key === 'app_settings') {
          const value = localStorage.getItem(key);
          if (value !== null) backup[key] = value;
        }
      }
      backup.gx_sales_v2 = JSON.stringify([{ id: 'ui-restored-sale', total: 99 }]);
      backup.gx_customers = JSON.stringify([{ id: 'ui-restored-customer' }]);
      return backup;
    });

    await fileInput.setInputFiles({
      name: 'full-native.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fullNativeBackup)),
    });
    await expect(page.getByText(/تم استعادة النسخة بنجاح/).first()).toBeVisible();

    const result = await page.evaluate(() => ({
      sales: localStorage.getItem('gx_sales_v2'),
      customers: localStorage.getItem('gx_customers'),
      backupSettings: localStorage.getItem('gx_backup_settings'),
      appSettings: localStorage.getItem('app_settings'),
    }));
    expect(result.sales).toContain('ui-restored-sale');
    expect(result.customers).toContain('ui-restored-customer');
    expect(result.customers).not.toContain('ui-stale-customer');
    expect(result.backupSettings).toContain('autoBackupEnabled');
    expect(result.appSettings).toContain('GLEAMEX');
  });
});

import { test, expect, type Page } from '@playwright/test';
import { seedApp, loginAsOwner } from './support/app';

async function snapshot(page: Page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])));
}
async function upload(page: Page, data: unknown) {
  await page.locator('input[type=file]').setInputFiles({ name: 'qa-backup.json', mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });
}
async function makeManifest(page: Page, partial = false) {
  return page.evaluate(async flag => {
    const read = (key: string) => {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    };
    const backup = {
      manifest: {
        version: '1.0.0',
        createdAt: '2026-12-06T00:00:00.000Z',
        machineId: 'qa-e2e',
        appVersion: '3.1.1',
        checksum: '',
        partial: flag,
      },
      sales: read('gx_sales_v2'),
      inventory: {
        CUSTOMERS: read('gx_customers'),
        WALLETS: read('gx_wallets'),
      },
      gx_partners: read('gx_partners'),
    };
    const clone = { ...backup, manifest: { ...backup.manifest, checksum: '' } };
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(clone)));
    backup.manifest.checksum = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    return backup;
  }, partial);
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => console.log('PAGEERROR', error.message));
  await seedApp(page); await loginAsOwner(page); await page.goto('/settings');
  await page.getByRole('button', { name: 'النسخ الاحتياطي', exact: true }).click();
  await expect(page.locator('input[type=file]')).toHaveCount(1);
  await page.evaluate(() => {
    localStorage.setItem('gx_sales_v2', JSON.stringify([{ id: 'qa-sale', total: 250 }]));
    localStorage.setItem('gx_customers', JSON.stringify([{ id: 'qa-customer', name: 'عميل اختبار' }]));
    localStorage.setItem('gx_wallets', JSON.stringify([{ id: 'qa-wallet', balance: 250 }]));
    localStorage.setItem('gx_partners', JSON.stringify([{ id: 'qa-partner', share: 50 }]));
  });
  await page.waitForTimeout(300);
});

test('healthy full file restores every business key with exact values', async ({ page }) => {
  const backup = await makeManifest(page);
  await page.evaluate(() => {
    localStorage.setItem('gx_sales_v2', JSON.stringify([{ id: 'stale', total: 1 }]));
    localStorage.setItem('gx_customers', '[]');
    localStorage.setItem('gx_partners', '[]');
    localStorage.setItem('gx_qa_stale', '[]');
  });
  await page.evaluate(() => {
    const original = window.setTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => delay === 1500 ? 0 : original(handler, delay, ...args)) as typeof window.setTimeout;
  });
  await upload(page, backup);
  await expect(page.getByText('✅ تم استعادة النسخة بنجاح', { exact: true })).toBeVisible();
  const actual = await snapshot(page);
  expect(JSON.parse(actual.gx_sales_v2!)).toEqual(backup.sales);
  expect(JSON.parse(actual.gx_customers!)).toEqual(backup.inventory.CUSTOMERS);
  expect(JSON.parse(actual.gx_wallets!)).toEqual(backup.inventory.WALLETS);
  expect(JSON.parse(actual.gx_partners!)).toEqual(backup.gx_partners);
  expect(actual.gx_qa_stale).toBeUndefined();
  await page.screenshot({ path: test.info().outputPath('healthy.png'), fullPage: true });
});

test('edited checksum, truncated JSON and partial files are refused without any storage change', async ({ page }) => {
  const full = await makeManifest(page);
  const before = await snapshot(page);
  const corrupt = structuredClone(full); corrupt.sales[0].total = 999;
  await upload(page, corrupt);
  await expect(page.getByText('ملف النسخة غير سليم', { exact: true })).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
  await upload(page, JSON.stringify(full).slice(0, -20));
  await expect(page.getByText('ملف النسخة الاحتياطية غير صالح أو تالف — لم يتم تغيير أي بيانات', { exact: true })).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
  await upload(page, await makeManifest(page, true));
  await expect(page.getByText('تم رفض النسخة الجزئية', { exact: true })).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
  await upload(page, { gx_sales_v2: '[]' });
  await expect(page.getByText('تم رفض النسخة الناقصة', { exact: true })).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
  await page.screenshot({ path: test.info().outputPath('rejected.png'), fullPage: true });
});

test('real Chromium storage rolls back after a mid-restore customer write fails', async ({ page }) => {
  const backup = await makeManifest(page);
  backup.sales = [{ id: 'new-sale', total: 500 }];
  backup.inventory.CUSTOMERS = [{ id: 'new-customer', name: 'جديد' }];
  backup.manifest.checksum = await page.evaluate(async data => {
    const clone = { ...data, manifest: { ...data.manifest, checksum: '' } };
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(clone)));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }, backup);
  const before = await snapshot(page);
  await page.evaluate(() => {
    const actual = window.localStorage;
    const original = actual.setItem.bind(actual);
    let writes = 0;
    let faulted = false;
    Object.assign(window, { __qaWrites: 0, __qaFaulted: false });
    const delegated = new Proxy(actual, {
      get(target, property) {
        if (property === 'setItem') return (key: string, value: string) => {
          writes++;
          Object.assign(window, { __qaWrites: writes });
          if (key === 'gx_customers' && String(value).includes('new-customer') && !faulted) {
            faulted = true;
            Object.assign(window, { __qaFaulted: true });
            throw new DOMException('QA mid-restore customer write', 'QuotaExceededError');
          }
          return original(key, value);
        };
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: delegated });
  });
  await upload(page, backup);
  await expect(page.getByText('ملف النسخة الاحتياطية غير صالح أو تالف — لم يتم تغيير أي بيانات', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __qaFaulted: boolean }).__qaFaulted)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __qaWrites: number }).__qaWrites)).toBeGreaterThan(3);
  expect(await snapshot(page)).toEqual(before);
  await page.screenshot({ path: test.info().outputPath('rollback.png'), fullPage: true });
});

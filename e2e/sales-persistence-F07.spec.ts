import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

const ROOT = '/home/ubuntu/retail-audit/f07-persistence';
const BASE = 'http://127.0.0.1:4847';
const FIRST = 'F07 Persistence 15700';
const NEXT = 'F07 Persistence 100';
const KEYS = ['gx_sales_v2', 'gx_sales', 'elahmed_sales', 'gx_invoice_counter_sales',
  'gx_invoice_counter', '__playwright_seed_applied__', 'gx_migration_v2',
  'gx_mobiles_v2', 'gx_wallet_transactions', 'gx_current_cart'];
type SavedSale = { id: string; invoiceNumber: string; total: number };

async function raw(page: Page) {
  return page.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), KEYS);
}

// This is an observation hook, not a persistence replacement: every native write
// still executes normally. No recovery, lock bypass, counter reset or reseeding.
async function observe(context: BrowserContext) {
  await context.exposeBinding('f07ObserveWrite', (_source, event: unknown) => {
    appendFileSync(join(ROOT, 'writes.jsonl'), `${JSON.stringify(event)}\n`);
  });
  await context.addInitScript(() => {
    const watched = (key: string) => /sales|invoice_counter|playwright_seed|migration/.test(key);
    const report = (operation: string, key: string | null, before: string | null, after: string | null) => {
      const fn = (window as unknown as { f07ObserveWrite: (event: unknown) => Promise<void> }).f07ObserveWrite;
      void fn({ operation, key, before, after, url: location.href, at: Date.now(), stack: new Error().stack }).catch(() => {});
    };
    const set = Storage.prototype.setItem;
    const remove = Storage.prototype.removeItem;
    const clear = Storage.prototype.clear;
    Storage.prototype.setItem = function (key, value) {
      const before = this.getItem(key);
      set.call(this, key, value);
      if (this === localStorage && watched(key)) report('set', key, before, this.getItem(key));
    };
    Storage.prototype.removeItem = function (key) {
      const before = this.getItem(key);
      remove.call(this, key);
      if (this === localStorage && watched(key)) report('remove', key, before, null);
    };
    Storage.prototype.clear = function () {
      const before = this === localStorage ? JSON.stringify({ ...localStorage }) : null;
      clear.call(this);
      if (this === localStorage) report('clear', null, before, null);
    };
  });
}

async function prepare(page: Page) {
  await seedApp(page); // Existing production-test fixture, installed exactly once.
  await loginAsOwner(page);
  await page.evaluate(({ first, next }) => {
    const product = (id: string, name: string, salePrice: number, quantity: number) => ({
      id, name, barcode: id, deviceType: 'mobile', category: 'F07', condition: 'new', quantity,
      oldCostPrice: 60, newCostPrice: 60, salePrice, profitMargin: 40, source: 'mobile', brand: 'F07', model: id,
      isArchived: false, deletedAt: null, createdAt: '2026-12-02T06:00:00.000Z', updatedAt: '2026-12-02T06:00:00.000Z',
    });
    const state = {
      gx_mobiles_v2: [product('f07-first', first, 15700, 1), product('f07-next', next, 100, 12)],
      gx_products: [], gx_sales_v2: [], gx_returns_v2: [], gx_stock_movements_v2: [], gx_audit_logs_v2: [],
      gx_wallets: [{ id: 'wallet_cash', name: 'الصندوق', balance: 0, isDefault: true, createdAt: '2026-12-02T06:00:00.000Z' }],
      gx_wallet_transactions: [], gx_current_cart: [], gx_held_invoices: [],
      app_settings: { companyName: 'F07 Persistence Synthetic', branchName: 'F07', blockSaleWithoutStock: true },
    };
    for (const [key, value] of Object.entries(state)) localStorage.setItem(key, JSON.stringify(value));
  }, { first: FIRST, next: NEXT });
  await page.goto(`${BASE}/pos`);
}

async function sell(page: Page, index: number) {
  await page.getByText(index === 1 ? FIRST : NEXT, { exact: true }).first().click();
  await page.getByRole('button', { name: /إتمام البيع/ }).click();
  await page.getByLabel('المبلغ المدفوع من العميل').fill(index === 1 ? '15700' : '100');
  await page.getByRole('button', { name: /تأكيد الدفع/ }).click();
  await expect.poll(async () => JSON.parse((await raw(page)).gx_sales_v2 || '[]').length).toBe(index);
  await expect(page.locator('button[aria-label^="إتمام البيع"]')).toBeVisible();
}

test('15700 sale and twelve later sales survive fixture navigation, sessions and real browser restart', async ({ playwright }, testInfo) => {
  mkdirSync(ROOT, { recursive: true });
  writeFileSync(join(ROOT, 'writes.jsonl'), '');
  const profile = await mkdtemp(join(tmpdir(), 'f07-persistence-'));
  const launch = async () => {
    const context = await playwright.chromium.launchPersistentContext(profile, {
      executablePath: process.env.F07_CHROMIUM || '/usr/bin/chromium', headless: true,
      locale: 'ar-EG', timezoneId: 'Africa/Cairo', serviceWorkers: 'block',
    });
    await observe(context);
    return context;
  };
  let context = await launch();
  let page = context.pages()[0] || await context.newPage();
  let firstId = '';
  const snapshots: unknown[] = [];
  let previous: Record<string, string | null> | undefined;
  const checkpoint = async (label: string, count: number, unchanged = false) => {
    const state = await raw(page);
    const sales: SavedSale[] = JSON.parse(state.gx_sales_v2 || '[]');
    snapshots.push({ label, at: new Date().toISOString(), raw: state });
    // Save evidence before assertions so a failure cannot erase its own evidence.
    writeFileSync(join(ROOT, 'raw-checkpoints.json'), JSON.stringify(snapshots, null, 2));
    expect(sales).toHaveLength(count);
    if (count) {
      firstId ||= sales.find((sale) => sale.total === 15700)?.id || '';
      expect(firstId).not.toBe('');
      expect(sales.find((sale) => sale.id === firstId)?.total).toBe(15700);
      expect(sales.map((sale) => sale.invoiceNumber).sort()).toEqual(
        Array.from({ length: count }, (_, i) => `ACC-${String(i + 1).padStart(6, '0')}`));
      expect(new Set(sales.map((sale) => sale.id)).size).toBe(count);
      expect(Number(state.gx_invoice_counter_sales)).toBe(count);
      expect(sales.reduce((sum, sale) => sum + sale.total, 0)).toBe(15700 + (count - 1) * 100);
    }
    expect(state.__playwright_seed_applied__).toBe('true');
    if (unchanged) expect(state).toEqual(previous);
    previous = state;
    console.log(`F07 checkpoint: ${label}; sales=${count}; counter=${state.gx_invoice_counter_sales}`);
  };
  try {
    await prepare(page);
    await checkpoint('fixture-once-before-sales', 0);
    for (let index = 1; index <= 13; index++) {
      await sell(page, index);
      await checkpoint(`sale-${index}-confirmed`, index);
      if (index === 1 || index === 7 || index === 13) {
        await page.reload();
        await expect(page.getByTestId('app-main')).toBeVisible();
        await checkpoint(`reload-after-${index}`, index, true);
      }
      if (index === 4) {
        await page.goto(`${BASE}/sales`);
        await expect(page.getByTestId('app-main')).toBeVisible();
        await checkpoint('sales-navigation-after-4', index, true);
        await page.goto(`${BASE}/pos`);
        await checkpoint('pos-navigation-after-4', index, true);
      }
      if (index === 9) {
        await page.getByRole('button', { name: /تسجيل الخروج/ }).click();
        await expect(page.getByTestId('login-submit')).toBeVisible();
        await checkpoint('logout-after-9', index, true);
        await loginAsOwner(page);
        await page.goto(`${BASE}/pos`);
        await checkpoint('login-after-9', index, true);
      }
      if (index === 11) {
        await context.close(); // Flush Chromium's real persistent profile naturally.
        context = await launch(); // No storageState restore or seed on reopen.
        page = context.pages()[0] || await context.newPage();
        await page.goto(`${BASE}/login`);
        await expect(page.getByTestId('login-submit')).toBeVisible();
        await checkpoint('browser-reopened-before-login-after-11', index, true);
        await loginAsOwner(page);
        await page.goto(`${BASE}/pos`);
        await checkpoint('browser-reopened-login-after-11', index, true);
      }
    }
    await context.close();
    context = await launch();
    page = context.pages()[0] || await context.newPage();
    await page.goto(`${BASE}/login`);
    await checkpoint('browser-reopened-final-before-login', 13, true);
    await loginAsOwner(page);
    await page.goto(`${BASE}/sales`);
    await expect(page.getByRole('row').filter({ hasText: 'ACC-000013' })).toBeVisible();
    await checkpoint('final-sales-view', 13, true);
    await testInfo.attach('raw-checkpoints', { path: join(ROOT, 'raw-checkpoints.json'), contentType: 'application/json' });
  } catch (error) {
    await page.screenshot({ path: join(ROOT, 'failure.png'), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

import { expect, test } from '@playwright/test';
import { loginAsOwner, seedApp } from './support/app';

// The shop is in Cairo; changing the cashier device's display zone must not change the ledger day.
for (const timezoneId of ['UTC', 'Africa/Cairo']) {
  test.describe(`reporting day on ${timezoneId}`, () => {
    test.use({ timezoneId });
    test('a real 00:30 Cairo sale remains in Dashboard and Reports after 02:00', async ({ page }, info) => {
      await page.clock.setFixedTime(new Date('2026-12-01T22:30:00.000Z'));
      await seedApp(page);
      await page.addInitScript(() => {
        if (localStorage.getItem('qa-time-seeded')) return;
        localStorage.setItem('gx_mobiles_v2', JSON.stringify([{
          id: 'time-product', name: 'هاتف اختبار التوقيت', barcode: '6290000000229', deviceType: 'mobile',
          category: 'موبايلات', condition: 'new', quantity: 4, oldCostPrice: 50, newCostPrice: 50,
          salePrice: 180.25, supplier: '', serialNumber: '', taxExcluded: false,
          createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-01T08:00:00Z',
        }]));
        localStorage.setItem('qa-time-seeded', 'yes');
      });
      await loginAsOwner(page);
      await page.goto('/pos');
      const scan = page.getByLabel('بحث عن منتج — F1 للتركيز — Enter للإضافة');
      await scan.fill('6290000000229');
      await scan.press('Enter');
      await page.getByRole('button', { name: /إتمام البيع —/ }).click();
      await page.getByLabel('المبلغ المدفوع من العميل').fill('200');
      await page.getByRole('button', { name: 'تأكيد الدفع وإتمام البيع' }).click();
      await expect(page.getByRole('region', { name: 'تمت العملية بنجاح' })).toBeVisible();
      const ledger = () => page.evaluate(() => JSON.parse(localStorage.getItem('gx_sales_v2') || '[]'));
      const first = await ledger();
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({ date: '2026-12-01T22:30:00.000Z', total: 180.25 });
      const expected = '١٨٠٫٢٥ ج.م';
      for (const instant of ['2026-12-01T22:30:00.000Z', '2026-12-02T00:05:00.000Z']) {
        await page.clock.setFixedTime(new Date(instant));
        await page.goto('/');
        const dash = page.getByText('صافي مبيعات اليوم', { exact: true }).locator('../..');
        await expect(dash).toBeVisible();
        const dashboard = await dash.innerText();
        await page.goto('/reports');
        await page.getByRole('button', { name: 'اليوم', exact: true }).click();
        const report = page.getByText('صافي المبيعات', { exact: true }).locator('..');
        await expect(report).toBeVisible();
        const reports = await report.innerText();
        const proof = { timezoneId, instant, invoice: first[0].invoiceNumber, total: first[0].total, dashboard, reports };
        await info.attach(`cards-${instant.slice(11,16).replace(':','-')}`, { body: JSON.stringify(proof, null, 2), contentType: 'application/json' });
        console.log('TIME-EVIDENCE', JSON.stringify(proof));
        expect.soft(dashboard).toContain(expected);
        expect.soft(reports).toContain(expected);
        expect(await ledger()).toEqual(first);
      }
    });
  });
}

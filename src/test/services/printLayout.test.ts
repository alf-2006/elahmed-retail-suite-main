import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import type { Sale } from '@/domain/types';
import type { RepairTicket, RepairTicketPart } from '@/data/repairsData';
import { buildInvoiceHtml } from '@/services/invoicePrinter';
import { buildRepairReceiptHtml } from '@/services/repairReceiptPrinter';

const longArabicName = 'هاتف سامسونج جالاكسي ألترا إصدار الشرق الأوسط بذاكرة كبيرة';
const longArabicIssue = 'استبدال شاشة مكسورة مع اختبار الكاميرا والشحن ونقل البيانات بالكامل';

function makeSale(): Sale {
  return {
    id: 'sale-print-layout',
    invoiceNumber: 'SAL-009876',
    date: '2026-12-01T10:00:00.000Z',
    items: [{ productId: 'p1', name: longArabicName, qty: 2, price: 9876543.21, cost: 8000000, lineDiscount: 0 }],
    subtotal: 19753086.42,
    discount: 0,
    total: 19753086.42,
    totalCost: 16000000,
    grossProfit: 3753086.42,
    marginPct: 19,
    paymentMethod: 'cash',
    employee: 'اختبار',
    customerName: 'عميل عربي باسم طويل للتأكد من عدم قص الحقل',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
  };
}

function makeRepair(): RepairTicket {
  return {
    id: 'repair-print-layout',
    ticket_no: 'REP-009876',
    customer_name: 'عميل إصلاح باسم عربي طويل للتأكد من تطابق الحقول',
    customer_phone: '01012345678',
    device_category: 'mobile',
    device_brand: 'سامسونج',
    device_model: 'جالاكسي ألترا إصدار الشرق الأوسط بسعة تخزين كبيرة',
    imei_or_serial: '356789012345678',
    issue_description: longArabicIssue,
    accessories_received: 'علبة وشاحن أصلي وجراب وواقي شاشة',
    status: 'ready',
    package_price: 1234567.89,
    final_cost: 2345678.91,
    deposit_amount: 345678.12,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    receipt_notes: 'يرجى مراجعة الجهاز عند الاستلام والتأكد من سلامة كل الوظائف',
  };
}

function makePart(): RepairTicketPart {
  return {
    id: 'repair-part-print-layout',
    ticket_id: 'repair-print-layout',
    part_id: 'part-1',
    partName: 'شاشة أموليد أصلية عالية الجودة إصدار الشرق الأوسط',
    qty: 2,
    unit_cost: 765432.1,
    status: 'used',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function setPaperWidth(paperWidth: 58 | 80) {
  localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({
    paperWidth,
    printerName: paperWidth === 58 ? '80mm legacy name' : '58mm legacy name',
  }));
}

function assertThermalWidth(html: string, width: 58 | 80) {
  expect(html).toContain(`@page { size: ${width}mm auto; margin: 0; }`);
  expect(html).toContain(`width: ${width}mm;`);
  expect(html).toContain(`max-width: ${width}mm;`);
  expect(html).toContain('box-sizing: border-box');
  expect(html).toContain('overflow-wrap: anywhere');
  expect(html).toContain('word-break: break-word');
  expect(html).not.toContain('640px');
  expect(html).not.toContain('padding:32px');
}

describe('thermal sale and repair print layout contract', () => {
  beforeEach(() => localStorage.clear());

  for (const width of [58, 80] as const) {
    it(`keeps sale receipt content inside ${width}mm and preserves long Arabic item/value cells`, () => {
      setPaperWidth(width);
      const html = buildInvoiceHtml(makeSale());
      assertThermalWidth(html, width);

      const document = new DOMParser().parseFromString(html, 'text/html');
      const row = document.querySelector('tbody tr');
      expect(row?.children[0].textContent).toContain(longArabicName);
      expect(row?.children[1].textContent?.trim()).toBe('2');
      expect(row?.children[2].textContent?.trim()).toBe('9876543.21');
      expect(row?.children[3].textContent?.trim()).toBe('19753086.42');
      expect(document.body.textContent).toContain('عميل عربي باسم طويل للتأكد من عدم قص الحقل');
    });

    it(`keeps repair receipt content inside ${width}mm and keeps labels paired with values`, () => {
      setPaperWidth(width);
      const html = buildRepairReceiptHtml(makeRepair(), [makePart()], {
        barcodeHtml: '<svg aria-label="REP-009876"></svg>',
      });
      assertThermalWidth(html, width);

      const document = new DOMParser().parseFromString(html, 'text/html');
      const detailRows = [...document.querySelectorAll('.details-table tr')].map((row) => [
        row.querySelector('th')?.textContent?.trim(),
        row.querySelector('td')?.textContent?.trim(),
      ]);
      expect(detailRows).toContainEqual(['العميل', 'عميل إصلاح باسم عربي طويل للتأكد من تطابق الحقول']);
      expect(detailRows).toContainEqual(['الجهاز', 'سامسونج جالاكسي ألترا إصدار الشرق الأوسط بسعة تخزين كبيرة']);
      expect(detailRows).toContainEqual(['العطل', longArabicIssue]);

      const partRow = document.querySelector('.parts-table tbody tr');
      expect(partRow?.children[0].textContent).toContain('شاشة أموليد أصلية عالية الجودة إصدار الشرق الأوسط');
      expect(partRow?.children[1].textContent?.trim()).toBe('2');
      expect(partRow?.children[2].textContent).toContain('1,530,864.2');
      expect(document.body.textContent).toContain('2,345,678.91 ج.م');
      expect(document.body.textContent).toContain('345,678.12 ج.م');
      expect(document.querySelector('.barcode')?.textContent).toBe('');
      expect(document.querySelector('.barcode svg')?.getAttribute('aria-label')).toBe('REP-009876');
    });
  }
});

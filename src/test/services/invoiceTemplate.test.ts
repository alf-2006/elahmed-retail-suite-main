import { beforeEach, describe, expect, it } from 'vitest';
import { buildInvoiceHtml, DEFAULT_INVOICE_TEMPLATE, getInvoiceTemplateSettings } from '@/services/invoicePrinter';
import { lastUsedInvoiceSequence, previewInvoiceNumber } from '@/lib/invoiceNumbering';
import { addRepairTicket } from '@/data/repairsData';
import { STORAGE_KEYS } from '@/config';
import type { Sale } from '@/domain/types';

function makeSale(overrides: Partial<Sale> = {}): Sale {
  return {
    id: 'sale-1',
    invoiceNumber: 'SAL-000001',
    date: new Date('2026-01-15T10:00:00Z').toISOString(),
    items: [
      { productId: 'p1', name: 'شاحن سامسونج', qty: 2, price: 250, cost: 150, lineDiscount: 0 },
    ],
    subtotal: 500,
    discount: 50,
    total: 450,
    totalCost: 300,
    grossProfit: 150,
    marginPct: 33,
    paymentMethod: 'cash',
    employee: 'admin',
    customerName: 'محمد',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
    ...overrides,
  } as Sale;
}

function saveInvoiceSettings(settings: Record<string, unknown>) {
  localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, JSON.stringify(settings));
}

beforeEach(() => {
  localStorage.clear();
});

describe('قالب الفاتورة المطبوعة', () => {
  it('يستخدم رسالة التذييل المحفوظة بدل النص الثابت', () => {
    saveInvoiceSettings({ footerMessage: 'زيارة سعيدة يا فندم' });
    const html = buildInvoiceHtml(makeSale());
    expect(html).toContain('زيارة سعيدة يا فندم');
    expect(html).not.toContain('شكراً لزيارتكم');
  });

  it('يخفي رقم الفاتورة وتاريخها عند إيقاف الخيارين', () => {
    saveInvoiceSettings({ showInvoiceNo: false, showDate: false });
    const html = buildInvoiceHtml(makeSale());
    expect(html).not.toContain('فاتورة رقم:');
    expect(html).not.toContain('التاريخ:');
    expect(html).toContain('الإجمالي:');
  });

  it('يخفي بيانات العميل وطريقة الدفع عند إيقافهما', () => {
    saveInvoiceSettings({ showClientDetails: false, showPaymentMethod: false });
    const html = buildInvoiceHtml(makeSale());
    expect(html).not.toContain('العميل:');
    expect(html).not.toContain('طريقة الدفع:');
  });

  it('يعرض تفاصيل الدفع المختلط (نقدي/بطاقة)', () => {
    const html = buildInvoiceHtml(makeSale({ paymentMethod: 'split', cashAmount: 200, cardAmount: 250 }));
    expect(html).toContain('نقدي 200.00');
    expect(html).toContain('بطاقة 250.00');
  });

  it('يهرّب HTML في اسم المنتج ورسالة التذييل', () => {
    saveInvoiceSettings({ footerMessage: '<b>خطر</b>' });
    const html = buildInvoiceHtml(makeSale({
      items: [{ productId: 'p2', name: '<script>x</script>', qty: 1, price: 10, cost: 5, lineDiscount: 0 }],
    }));
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;b&gt;خطر&lt;/b&gt;');
  });

  it('يرجع الإعدادات الافتراضية عند وجود بيانات تالفة', () => {
    localStorage.setItem(STORAGE_KEYS.INVOICE_SETTINGS, '{not json');
    expect(getInvoiceTemplateSettings()).toEqual(DEFAULT_INVOICE_TEMPLATE);
  });
});

describe('معاينة أرقام الفواتير من الإعدادات', () => {
  it('يعرض الرقم التالي الحقيقي للمبيعات بدل 000001 ثابت', () => {
    saveInvoiceSettings({ sales: { prefix: 'SAL-', padding: 6 } });
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([
      { invoiceNumber: 'SAL-000003' },
      { invoiceNumber: 'SAL-000007' },
      { invoiceNumber: 'INV-000020' },
    ]));
    expect(lastUsedInvoiceSequence('sales')).toBe(7);
    expect(previewInvoiceNumber('sales')).toBe('SAL-000008');
  });

  it('يعاين بالبادئة الجديدة قبل الحفظ', () => {
    saveInvoiceSettings({ sales: { prefix: 'SAL-', padding: 6 } });
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify([{ invoiceNumber: 'SAL-000004' }]));
    expect(previewInvoiceNumber('sales', { prefix: 'POS-', padding: 3 })).toBe('POS-001');
  });

  it('تذاكر الصيانة تُرقّم من إعدادات «إصلاحات»', async () => {
    saveInvoiceSettings({ repair: { prefix: 'REP-', padding: 4 } });
    const ticket = await addRepairTicket({ customer_name: 'عميل تجربة', device_type: 'موبايل' } as never);
    expect(ticket.ticket_no).toBe('REP-0001');
  });
});

describe('عرض ورق الطباعة من الإعدادات', () => {
  const saveAppSettings = (obj: Record<string, unknown>) =>
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify(obj));

  it('يستخدم 58mm عند اختيار الورق الصغير', () => {
    saveAppSettings({ printerName: '58mm Thermal Printer' });
    const html = buildInvoiceHtml(makeSale());
    expect(html).toContain('size: 58mm auto');
    expect(html).toContain('width: 58mm');
  });

  it('يستخدم 80mm افتراضياً', () => {
    saveAppSettings({ printerName: '80mm Thermal Printer' });
    const html = buildInvoiceHtml(makeSale());
    expect(html).toContain('size: 80mm auto');
    expect(html).toContain('width: 80mm');
  });
});

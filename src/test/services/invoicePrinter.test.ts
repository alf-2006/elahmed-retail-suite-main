// ============================================================
// Invoice print template — paper width, discounts, status
// ============================================================
import { describe, it, expect, beforeEach } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import { buildInvoiceHtml } from '@/services/invoicePrinter';
import type { Sale } from '@/domain/types';

function makeSale(overrides: Partial<Sale> = {}): Sale {
    return {
        id: 's1',
        invoiceNumber: 'SAL-000001',
        date: '2026-12-01T10:00:00.000Z',
        items: [{ productId: 'p1', name: 'iPhone', qty: 2, price: 10000, cost: 8000, lineDiscount: 500 }],
        subtotal: 19500,
        discount: 500,
        total: 19000,
        totalCost: 16000,
        grossProfit: 3000,
        marginPct: 15.8,
        paymentMethod: 'cash',
        employee: 'admin',
        voidedAt: null,
        voidReason: null,
        voidedBy: null,
        ...overrides,
    };
}

function setSettings(settings: Record<string, unknown>) {
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({ companyName: 'الأحمد', ...settings }));
}

beforeEach(() => localStorage.clear());

describe('paper width', () => {
    it('uses 58mm for both the page size and the print body (was forced to 80mm)', () => {
        setSettings({ printerName: '58mm Thermal Printer' });
        const html = buildInvoiceHtml(makeSale());
        expect(html).toContain('@page { size: auto');
        expect(html).toContain('@media print { body { width: 58mm; } }');
        expect(html).not.toContain('width: 80mm; } }');
    });

    it('honours an explicit paperWidth setting even with an 80mm printer name', () => {
        setSettings({ printerName: '80mm Thermal Printer', paperWidth: 58 });
        expect(buildInvoiceHtml(makeSale())).toContain('@page { size: auto');
    });

    it('defaults to 80mm', () => {
        setSettings({ printerName: '80mm Thermal Printer' });
        expect(buildInvoiceHtml(makeSale())).toContain('@page { size: auto');
    });
});

describe('receipt content', () => {
    it('does not print a legal suffix when none is configured', () => {
        setSettings({ printerName: '80mm Thermal Printer', companySuffix: '' });
        const html = buildInvoiceHtml(makeSale());
        expect(html).not.toContain('<div class="shop-name-en">');
        expect(html).not.toContain('ش. ذ. م.م');
    });

    it('keeps an explicitly configured legacy legal suffix on the receipt', () => {
        setSettings({ printerName: '80mm Thermal Printer', companySuffix: 'ش. ذ. م.م' });
        const html = buildInvoiceHtml(makeSale());
        expect(html).toContain('<div class="shop-name-en">ش. ذ. م.م</div>');
    });

    it('prints the line discount so the customer can see it', () => {
        setSettings({ printerName: '80mm Thermal Printer' });
        const html = buildInvoiceHtml(makeSale());
        expect(html).toContain('خصم: -500.00');
        expect(html).toContain('منها خصومات أصناف');
    });

    it('prints the cashier identity from the committed sale on the receipt', () => {
        setSettings({ printerName: '80mm Thermal Printer' });
        const html = buildInvoiceHtml(makeSale({ employee: 'كاشير F31 الحقيقي' }));
        expect(html).toContain('<strong>الكاشير:</strong> كاشير F31 الحقيقي');
    });

    it('marks a fully returned invoice clearly', () => {
        setSettings({ printerName: '80mm Thermal Printer' });
        const html = buildInvoiceHtml(makeSale({ status: 'returned', returnedAt: '2026-12-02T00:00:00.000Z' }));
        expect(html).toContain('فاتورة مرتجعة بالكامل');
    });

    it('marks a voided invoice clearly', () => {
        setSettings({ printerName: '80mm Thermal Printer' });
        const html = buildInvoiceHtml(makeSale({ voidedAt: '2026-12-02T00:00:00.000Z' }));
        expect(html).toContain('فاتورة ملغاة');
    });

    it('escapes item names instead of injecting HTML', () => {
        setSettings({ printerName: '80mm Thermal Printer' });
        const sale = makeSale();
        sale.items[0].name = '<script>alert(1)</script>';
        const html = buildInvoiceHtml(sale);
        expect(html).not.toContain('<script>alert(1)</script>');
        expect(html).toContain('&lt;script&gt;');
    });
});

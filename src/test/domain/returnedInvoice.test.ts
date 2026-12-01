// ============================================================
// Full return keeps the invoice (status 'returned') instead of deleting it
// ============================================================
import { describe, it, expect } from 'vitest';
import type { Sale } from '@/domain/types';
import { markInvoiceReturned } from '@/services/saleService';
import { filterActiveSales, isVoidedSale } from '@/domain/calculations/salesAnalytics';
import { summarizeReturns } from '@/domain/calculations/returnsAnalytics';

function makeSale(overrides: Partial<Sale> = {}): Sale {
    return {
        id: 'sale-1',
        invoiceNumber: 'SAL-000001',
        date: '2026-01-15T10:00:00.000Z',
        items: [{ productId: 'p1', name: 'iPhone', qty: 1, price: 10000, cost: 8000, lineDiscount: 0 }],
        subtotal: 10000,
        discount: 0,
        total: 10000,
        totalCost: 8000,
        grossProfit: 2000,
        marginPct: 20,
        paymentMethod: 'cash',
        employee: 'admin',
        voidedAt: null,
        voidReason: null,
        voidedBy: null,
        ...overrides,
    };
}

describe('markInvoiceReturned', () => {
    it('keeps the invoice in history and marks it as returned', () => {
        const { returnedSale, auditEntry } = markInvoiceReturned(makeSale(), 'ret-1', 'admin');
        expect(returnedSale.status).toBe('returned');
        expect(returnedSale.returnedAt).toBeTruthy();
        expect(returnedSale.returnRecordId).toBe('ret-1');
        expect(returnedSale.voidedAt).toBeNull();
        expect(auditEntry.action).toBe('sale_returned');
    });

    it('still counts the sale in the period it happened (refund is subtracted separately)', () => {
        const { returnedSale } = markInvoiceReturned(makeSale(), 'ret-1', 'admin');
        expect(isVoidedSale(returnedSale)).toBe(false);
        expect(filterActiveSales([returnedSale])).toHaveLength(1);
    });

    it('refuses to return an invoice that was already deleted', () => {
        expect(() => markInvoiceReturned(makeSale({ status: 'deleted' }), 'ret-1', 'admin')).toThrow();
    });

    it('does not change the invoice totals', () => {
        const sale = makeSale();
        const { returnedSale } = markInvoiceReturned(sale, 'ret-1', 'admin');
        expect(returnedSale.total).toBe(sale.total);
        expect(returnedSale.grossProfit).toBe(sale.grossProfit);
    });
});

describe('returns analytics with returned invoices', () => {
    it('subtracts the refund of a fully returned invoice', () => {
        const { returnedSale } = markInvoiceReturned(makeSale(), 'ret-1', 'admin');
        const impact = summarizeReturns([
            {
                id: 'ret-1',
                returnNumber: 'RET-1',
                originalSaleId: 'sale-1',
                originalInvoiceNumber: 'SAL-000001',
                date: '2026-12-01',
                items: [{ productId: 'p1', name: 'iPhone', qty: 1, price: 10000, reason: 'عيب' }],
                totalRefund: 10000,
                createdAt: '2026-12-01T10:00:00.000Z',
            },
        ], [returnedSale]);

        expect(impact.count).toBe(1);
        expect(impact.refund).toBe(10000);
        expect(impact.refundedCost).toBe(8000);
        expect(impact.refundedProfit).toBe(2000);
    });

    it('still ignores refunds of deleted invoices (their sale is not counted)', () => {
        const impact = summarizeReturns([
            {
                id: 'ret-2',
                returnNumber: 'RET-2',
                originalSaleId: 'sale-1',
                originalInvoiceNumber: 'SAL-000001',
                date: '2026-12-01',
                items: [{ productId: 'p1', name: 'iPhone', qty: 1, price: 10000, reason: 'عيب' }],
                totalRefund: 10000,
                createdAt: '2026-12-01T10:00:00.000Z',
            },
        ], [makeSale({ status: 'deleted', voidedAt: '2026-01-16T00:00:00.000Z' })]);
        expect(impact.count).toBe(0);
        expect(impact.refund).toBe(0);
    });
});

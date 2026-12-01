import { describe, it, expect } from 'vitest';
import {
    buildReturnSnapshot,
    diffReturnSnapshot,
    describeReturnSnapshotChange,
    soldQtyForProduct,
} from '@/domain/returnSnapshot';

const sale = {
    id: 'sale-1',
    voidedAt: null,
    total: 4700,
    discount: 0,
    items: [
        { productId: 'p1', qty: 3 },
        { productId: 'p2', qty: 2 },
    ],
};

const partialReturn = {
    id: 'ret-1',
    originalSaleId: 'sale-1',
    totalRefund: 1500,
    items: [{ productId: 'p1', qty: 1 }],
};

describe('buildReturnSnapshot', () => {
    it('captures the refunded cents of the sale only', () => {
        const snap = buildReturnSnapshot(sale, [partialReturn, { ...partialReturn, id: 'x', originalSaleId: 'other' }]);
        expect(snap.saleId).toBe('sale-1');
        expect(snap.refundedCents).toBe(150000);
    });

    it('is stable regardless of return order', () => {
        const a = buildReturnSnapshot(sale, [partialReturn, { ...partialReturn, id: 'ret-2', totalRefund: 100 }]);
        const b = buildReturnSnapshot(sale, [{ ...partialReturn, id: 'ret-2', totalRefund: 100 }, partialReturn]);
        expect(a.signature).toBe(b.signature);
    });

    it('changes when a new return is recorded', () => {
        const before = buildReturnSnapshot(sale, []);
        const after = buildReturnSnapshot(sale, [partialReturn]);
        expect(before.signature).not.toBe(after.signature);
    });
});

describe('diffReturnSnapshot', () => {
    it('reports no change for identical state', () => {
        const snap = buildReturnSnapshot(sale, [partialReturn]);
        const diff = diffReturnSnapshot(snap, sale, [partialReturn]);
        expect(diff.changed).toBe(false);
        expect(diff.reasons).toEqual([]);
    });

    it('detects a return recorded in another tab', () => {
        const snap = buildReturnSnapshot(sale, []);
        const diff = diffReturnSnapshot(snap, sale, [partialReturn]);
        expect(diff.changed).toBe(true);
        expect(diff.reasons).toContain('new_return_recorded');
    });

    it('detects an invoice voided in another tab', () => {
        const snap = buildReturnSnapshot(sale, []);
        const diff = diffReturnSnapshot(snap, { ...sale, voidedAt: '2026-12-02T10:00:00Z' }, []);
        expect(diff.changed).toBe(true);
        expect(diff.reasons).toContain('invoice_voided');
    });

    it('detects an invoice total changed in another tab', () => {
        const snap = buildReturnSnapshot(sale, []);
        const diff = diffReturnSnapshot(snap, { ...sale, total: 4000, discount: 700 }, []);
        expect(diff.changed).toBe(true);
        expect(diff.reasons).toContain('invoice_changed');
    });

    it('detects item quantity changes', () => {
        const snap = buildReturnSnapshot(sale, []);
        const diff = diffReturnSnapshot(snap, { ...sale, items: [{ productId: 'p1', qty: 2 }] }, []);
        expect(diff.changed).toBe(true);
        expect(diff.reasons).toContain('invoice_changed');
    });

    it('returns the refunded cents of the current state', () => {
        const snap = buildReturnSnapshot(sale, []);
        const diff = diffReturnSnapshot(snap, sale, [partialReturn]);
        expect(diff.refundedCents).toBe(150000);
    });
});

describe('describeReturnSnapshotChange', () => {
    it('returns an Arabic message per reason without duplicates', () => {
        const message = describeReturnSnapshotChange(['invoice_voided', 'invoice_voided']);
        expect(message).toContain('اتلغت');
        expect(message.split(' | ')).toHaveLength(1);
    });

    it('joins multiple reasons', () => {
        const message = describeReturnSnapshotChange(['new_return_recorded', 'invoice_changed']);
        expect(message.split(' | ')).toHaveLength(2);
    });
});

describe('soldQtyForProduct', () => {
    it('sums all lines of the same product', () => {
        const dup = { items: [{ productId: 'p1', qty: 1 }, { productId: 'p2', qty: 2 }, { productId: 'p1', qty: 3 }] };
        expect(soldQtyForProduct(dup, 'p1')).toBe(4);
    });

    it('returns 0 for a product not on the invoice', () => {
        expect(soldQtyForProduct(sale, 'missing')).toBe(0);
    });
});

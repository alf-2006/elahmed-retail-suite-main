// ============================================================
// Unit Tests — Returns Domain Logic
// Includes fraud-guard tests for double-return prevention
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import { processReturn, ReturnError, calculateAlreadyReturnedQty, planBatchRestoration, isFullReturn, calculateNetUnitPriceForProduct } from '@/domain/returns';
import type { Sale } from '@/domain/types';

// Mock audit to prevent localStorage.getItem in getMachineId()
vi.mock('@/domain/audit', () => ({
    createAuditEntry: vi.fn((_userId, action, entityType, entityId) => ({
        id: 'audit-mock-id',
        userId: _userId,
        action,
        entityType,
        entityId,
        beforeState: null,
        afterState: null,
        machineId: 'mock-machine-id',
        timestamp: new Date().toISOString(),
    })),
    createVoidAudit: vi.fn(),
}));


// ─── Fixtures ────────────────────────────────────────────────

const makeSale = (overrides: Partial<Sale> = {}): Sale => ({
    id: 'sale-1',
    invoiceNumber: 'INV-001',
    date: '2024-01-15T10:00:00Z',
    items: [
        { productId: 'prod-1', name: 'iPhone 15', qty: 3, price: 1500, cost: 1000, lineDiscount: 0 },
        { productId: 'prod-2', name: 'Case', qty: 2, price: 100, cost: 50, lineDiscount: 0 },
    ],
    subtotal: 4700,
    discount: 0,
    total: 4700,
    totalCost: 3100,
    grossProfit: 1600,
    marginPct: 34.0,
    paymentMethod: 'cash',
    employee: 'Ahmed',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
    ...overrides,
});

const currentQtys = { 'prod-1': 10, 'prod-2': 5 };

// ─── processReturn ────────────────────────────────────────────

describe('processReturn', () => {
    it('should create a valid return record', () => {
        const sale = makeSale();
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }],
            'عيب مصنعي',
            'user-1',
            currentQtys,
            [] // no prior returns
        );
        expect(returnRecord.originalSaleId).toBe('sale-1');
        expect(returnRecord.originalInvoiceNumber).toBe('INV-001');
        expect(returnRecord.totalRefund).toBeGreaterThan(0);
        expect(returnRecord.id).toBeDefined();
    });

    it('should calculate totalRefund correctly', () => {
        const sale = makeSale();
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 2 }], // 2 * 1500 = 3000
            'سبب الإرجاع',
            'user-1',
            currentQtys,
            []
        );
        expect(returnRecord.totalRefund).toBe(3000);
    });

    it('should create stock movements for returned items', () => {
        const sale = makeSale();
        const { stockMovements } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }],
            'سبب',
            'user-1',
            currentQtys,
            []
        );
        expect(stockMovements).toHaveLength(1);
        expect(stockMovements[0].type).toBe('return');
        expect(stockMovements[0].quantityChange).toBe(1); // stock returned
    });

    it('should create audit entries', () => {
        const sale = makeSale();
        const { auditEntries } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }],
            'سبب',
            'user-1',
            currentQtys,
            []
        );
        expect(auditEntries).toHaveLength(1);
    });

    it('should throw ReturnError when reason is empty', () => {
        const sale = makeSale();
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 1 }], '', 'user-1', currentQtys, [])
        ).toThrow(ReturnError);
    });

    it('should throw ReturnError when reason is only whitespace', () => {
        const sale = makeSale();
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 1 }], '   ', 'user-1', currentQtys, [])
        ).toThrow(ReturnError);
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 1 }], '   ', 'user-1', currentQtys, [])
        ).toThrow('سبب الإرجاع مطلوب');
    });

    it('should throw ReturnError for voided sale', () => {
        const sale = makeSale({ voidedAt: '2024-01-16T00:00:00Z' });
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 1 }], 'سبب', 'user-1', currentQtys, [])
        ).toThrow(ReturnError);
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 1 }], 'سبب', 'user-1', currentQtys, [])
        ).toThrow('لا يمكن إرجاع فاتورة ملغاة');
    });

    it('should throw ReturnError for product not in sale', () => {
        const sale = makeSale();
        expect(() =>
            processReturn(sale, [{ productId: 'unknown-prod', qty: 1 }], 'سبب', 'user-1', currentQtys, [])
        ).toThrow(ReturnError);
    });

    it('should throw ReturnError when returning more than sold qty', () => {
        const sale = makeSale();
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 10 }], 'سبب', 'user-1', currentQtys, []) // sold 3
        ).toThrow(ReturnError);
    });

    it('should throw ReturnError when qty is 0', () => {
        const sale = makeSale();
        expect(() =>
            processReturn(sale, [{ productId: 'prod-1', qty: 0 }], 'سبب', 'user-1', currentQtys, [])
        ).toThrow(ReturnError);
    });

    it('should handle multiple items in return', () => {
        const sale = makeSale();
        const { returnRecord, stockMovements } = processReturn(
            sale,
            [
                { productId: 'prod-1', qty: 1 },
                { productId: 'prod-2', qty: 1 },
            ],
            'سبب الإرجاع',
            'user-1',
            currentQtys,
            []
        );
        expect(returnRecord.items).toHaveLength(2);
        expect(stockMovements).toHaveLength(2);
        expect(returnRecord.totalRefund).toBe(1500 + 100);
    });

    // ── Fraud Guard Tests ──────────────────────────────────────────

    it('FRAUD GUARD: should throw when item was already fully returned', () => {
        const sale = makeSale();
        // Simulate a prior return that consumed all 3 units of prod-1
        const priorReturn = {
            originalSaleId: 'sale-1',
            items: [{ productId: 'prod-1', qty: 3 }],
        };
        expect(() =>
            processReturn(
                sale,
                [{ productId: 'prod-1', qty: 1 }],
                'second attempt',
                'user-1',
                currentQtys,
                [priorReturn]
            )
        ).toThrow('تم إرجاع "iPhone 15" بالكامل مسبقاً');
    });

    it('FRAUD GUARD: should throw when partial double-return exceeds remaining', () => {
        const sale = makeSale();
        // Prior return consumed 2 of 3 units — only 1 remains
        const priorReturn = {
            originalSaleId: 'sale-1',
            items: [{ productId: 'prod-1', qty: 2 }],
        };
        expect(() =>
            processReturn(
                sale,
                [{ productId: 'prod-1', qty: 2 }], // requesting 2 but only 1 available
                'second return',
                'user-1',
                currentQtys,
                [priorReturn]
            )
        ).toThrow('الحد الأقصى المتاح للإرجاع: 1');
    });

    it('FRAUD GUARD: should allow partial return when previous partial return left units remaining', () => {
        const sale = makeSale();
        // Prior return consumed 1 of 3 units — 2 remain
        const priorReturn = {
            originalSaleId: 'sale-1',
            items: [{ productId: 'prod-1', qty: 1 }],
        };
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 2 }],
            'rest of return',
            'user-1',
            currentQtys,
            [priorReturn]
        );
        expect(returnRecord.totalRefund).toBe(2 * 1500); // 3000
    });

    it('FRAUD GUARD: supports StoredReturnRecord field name (originalSaleId)', () => {
        const sale = makeSale();
        // StoredReturnRecord uses originalSaleId instead of saleId
        const priorReturn = {
            originalSaleId: 'sale-1', // data-layer field name
            items: [{ productId: 'prod-1', qty: 3 }],
        };
        expect(() =>
            processReturn(
                sale,
                [{ productId: 'prod-1', qty: 1 }],
                'attempt',
                'user-1',
                currentQtys,
                [priorReturn]
            )
        ).toThrow('تم إرجاع "iPhone 15" بالكامل مسبقاً');
    });

    it('FRAUD GUARD: returns from other sales do not affect this sale', () => {
        const sale = makeSale();
        // This return is for a DIFFERENT sale — should not affect sale-1
        const unrelatedReturn = {
            originalSaleId: 'sale-999',
            items: [{ productId: 'prod-1', qty: 3 }],
        };
        // Should succeed — different sale's returns don't count
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 3 }],
            'valid return',
            'user-1',
            currentQtys,
            [unrelatedReturn]
        );
        expect(returnRecord.totalRefund).toBe(3 * 1500);
    });
});

// ─── calculateAlreadyReturnedQty ─────────────────────────────

describe('calculateAlreadyReturnedQty', () => {
    it('returns empty map when no returns exist', () => {
        const result = calculateAlreadyReturnedQty('sale-1', []);
        expect(result.size).toBe(0);
    });

    it('sums quantities from multiple returns for the same sale', () => {
        const returns = [
            { originalSaleId: 'sale-1', items: [{ productId: 'p1', qty: 2 }] },
            { originalSaleId: 'sale-1', items: [{ productId: 'p1', qty: 1 }, { productId: 'p2', qty: 3 }] },
        ];
        const result = calculateAlreadyReturnedQty('sale-1', returns);
        expect(result.get('p1')).toBe(3);
        expect(result.get('p2')).toBe(3);
    });

    it('ignores returns for other sales', () => {
        const returns = [
            { originalSaleId: 'sale-other', items: [{ productId: 'p1', qty: 5 }] },
        ];
        const result = calculateAlreadyReturnedQty('sale-1', returns);
        expect(result.size).toBe(0);
    });
});

// ─── خصم الفاتورة في الاسترداد (جولة 11) ─────────────────────
describe('refund after invoice discount', () => {
    it('refunds the net amount, not the list price, for a full return', () => {
        const sale = makeSale({
            items: [{ productId: 'prod-1', name: 'iPhone 15', qty: 1, price: 42000, cost: 35000, lineDiscount: 0 }],
            subtotal: 42000,
            discount: 4200,
            total: 37800,
            totalCost: 35000,
            grossProfit: 2800,
        });
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }],
            'discounted return',
            'user-1',
            { 'prod-1': 5 },
            []
        );
        expect(returnRecord.totalRefund).toBe(37800);
    });

    it('allocates the invoice discount proportionally across lines', () => {
        // 1500*3 + 100*2 = 4700, invoice discount 470 => refunds 4230 in total
        const sale = makeSale({ discount: 470, total: 4230 });
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 3 }, { productId: 'prod-2', qty: 2 }],
            'full return',
            'user-1',
            currentQtys,
            []
        );
        expect(returnRecord.totalRefund).toBeCloseTo(4230, 2);
    });

    it('subtracts the line discount too', () => {
        const sale = makeSale({
            items: [{ productId: 'prod-1', name: 'iPhone 15', qty: 2, price: 1000, cost: 700, lineDiscount: 200 }],
            subtotal: 1800,
            discount: 0,
            total: 1800,
        });
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }],
            'one unit back',
            'user-1',
            currentQtys,
            []
        );
        expect(returnRecord.totalRefund).toBe(900);
    });

    it('keeps list-price refund when there is no discount', () => {
        const sale = makeSale();
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-2', qty: 2 }],
            'no discount',
            'user-1',
            currentQtys,
            []
        );
        expect(returnRecord.totalRefund).toBe(200);
    });
});

describe('processReturn quantity validation', () => {
    it('rejects fractional quantities so half a piece is never restocked', () => {
        const sale = makeSale();
        expect(() => processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1.5 }],
            'كسر',
            'tester',
            { 'prod-1': 3, 'prod-2': 2 },
            [],
        )).toThrow(/عددًا صحيحًا/);
    });

    it('still accepts whole quantities', () => {
        const sale = makeSale();
        const result = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 2 }],
            'إرجاع سليم',
            'tester',
            { 'prod-1': 3, 'prod-2': 2 },
            [],
        );
        expect(result.returnRecord.items[0].qty).toBe(2);
    });
});
describe('planBatchRestoration', () => {
    const batches = [
        { batchId: 'A', qtyFromBatch: 5 },
        { batchId: 'B', qtyFromBatch: 3 },
    ];

    it('restores the last batch first (LIFO) for the first return', () => {
        expect(planBatchRestoration(batches, 0, 2)).toEqual([{ batchId: 'B', amount: 2 }]);
    });

    it('keeps returning from B until it is exhausted, then moves to A', () => {
        expect(planBatchRestoration(batches, 2, 1)).toEqual([{ batchId: 'B', amount: 1 }]);
        expect(planBatchRestoration(batches, 3, 2)).toEqual([{ batchId: 'A', amount: 2 }]);
    });

    it('never restores more than the sold quantity of any batch across repeated partial returns', () => {
        const restored: Record<string, number> = { A: 0, B: 0 };
        let already = 0;
        for (const qty of [1, 1, 1, 1, 1, 1, 1, 1]) {
            for (const entry of planBatchRestoration(batches, already, qty)) {
                restored[entry.batchId] += entry.amount;
            }
            already += qty;
        }
        expect(restored).toEqual({ A: 5, B: 3 });
    });

    it('ignores a return beyond the sold batches and clamps offsets', () => {
        expect(planBatchRestoration(batches, 0, 99).reduce((s, e) => s + e.amount, 0)).toBe(8);
        expect(planBatchRestoration(batches, 10, 3)).toEqual([]);
    });

    it('skips zero-quantity batches', () => {
        expect(planBatchRestoration([
            { batchId: 'A', qtyFromBatch: 2 },
            { batchId: 'B', qtyFromBatch: 0 },
            { batchId: 'C', qtyFromBatch: 1 },
        ], 0, 3)).toEqual([
            { batchId: 'C', amount: 1 },
            { batchId: 'A', amount: 2 },
        ]);
    });
});
describe('full return refund rounding', () => {
    const roundingSale = (): Sale => makeSale({
        items: [{ productId: 'prod-1', name: 'Cable', qty: 3, price: 33.33, cost: 20, lineDiscount: 0 }],
        subtotal: 99.99,
        discount: 1,
        total: 98.99,
        totalCost: 60,
    });

    it('refunds exactly what the customer paid when every unit is returned', () => {
        const { returnRecord } = processReturn(
            roundingSale(),
            [{ productId: 'prod-1', qty: 3 }],
            'إرجاع كامل',
            'tester',
            currentQtys,
            [],
        );
        expect(returnRecord.totalRefund).toBe(98.99);
    });

    it('makes partial + remaining returns add up to the invoice total', () => {
        const sale = roundingSale();
        const first = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }],
            'جزئي',
            'tester',
            currentQtys,
            [],
        );
        const second = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 2 }],
            'الباقي',
            'tester',
            currentQtys,
            [{ originalSaleId: sale.id, items: [{ productId: 'prod-1', qty: 1 }], totalRefund: first.returnRecord.totalRefund }],
        );
        expect(Math.round((first.returnRecord.totalRefund + second.returnRecord.totalRefund) * 100)).toBe(9899);
    });
});

describe('processReturn with duplicate product lines', () => {
    const makeDupSale = (overrides: Partial<Sale> = {}): Sale => ({
        id: 'sale-dup',
        invoiceNumber: 'INV-DUP',
        date: '2024-02-01T10:00:00Z',
        items: [
            { productId: 'prod-1', name: 'iPhone 15', qty: 1, price: 1500, cost: 1000, lineDiscount: 0 },
            { productId: 'prod-2', name: 'Case', qty: 2, price: 100, cost: 50, lineDiscount: 0 },
            { productId: 'prod-1', name: 'iPhone 15', qty: 2, price: 1400, cost: 1000, lineDiscount: 0 },
        ],
        subtotal: 4500,
        discount: 0,
        total: 4500,
        totalCost: 4000,
        grossProfit: 700,
        marginPct: 14.9,
        paymentMethod: 'cash',
        employee: 'Ahmed',
        voidedAt: null,
        voidReason: null,
        voidedBy: null,
        ...overrides,
    });

    it('allows returning all units sold across duplicate lines', () => {
        const sale = makeDupSale();
        expect(() => processReturn(sale, [{ productId: 'prod-1', qty: 3 }], 'عيب', 'u1', currentQtys, []))
            .not.toThrow();
    });

    it('rejects returning more than the aggregated sold qty', () => {
        const sale = makeDupSale();
        expect(() => processReturn(sale, [{ productId: 'prod-1', qty: 4 }], 'عيب', 'u1', currentQtys, []))
            .toThrow();
    });

    it('detects a full return when duplicates are fully returned', () => {
        const sale = makeDupSale();
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 3 }, { productId: 'prod-2', qty: 2 }],
            'إرجاع كامل', 'u1', currentQtys, []
        );
        expect(
            isFullReturn(
                sale,
                new Map(),
                [{ productId: 'prod-1', qty: 3 }, { productId: 'prod-2', qty: 2 }]
            )
        ).toBe(true);
        expect(returnRecord.totalRefund).toBe(sale.total);
    });

    it('uses weighted net unit price across duplicate lines', () => {
        const sale = makeDupSale();
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }], 'عيب', 'u1', currentQtys, []
        );
        // (1500 + 2*1400) / 3 = 1433.33 -> rounded to 2 decimals
        expect(returnRecord.totalRefund).toBeCloseTo(1433.33, 2);
    });

    it('allocates invoice discount across duplicate lines when computing net unit price', () => {
        const sale = makeDupSale({ discount: 450, total: 4050 });
        const { returnRecord } = processReturn(
            sale,
            [{ productId: 'prod-1', qty: 1 }], 'عيب', 'u1', currentQtys, []
        );
        // product net = 4300 * (4050/4500) = 3870 ; unit = 1290
        expect(returnRecord.totalRefund).toBeCloseTo(1290, 2);
    });
});

describe('calculateNetUnitPriceForProduct', () => {
    it('returns 0 for a product not on the invoice', () => {
        const sale = { items: [{ productId: 'a', qty: 1, price: 10 }], discount: 0 } as unknown as Sale;
        expect(calculateNetUnitPriceForProduct(sale, 'missing')).toBe(0);
    });
    it('returns the plain unit price when there is no discount', () => {
        const sale = {
            items: [
                { productId: 'a', qty: 1, price: 100 },
                { productId: 'a', qty: 3, price: 100 },
            ],
            discount: 0,
        } as unknown as Sale;
        expect(calculateNetUnitPriceForProduct(sale, 'a')).toBe(100);
    });
    it('does not count a single-line return as a full return when duplicates exist', () => {
        const sale = makeSale({
            items: [
                { productId: 'prod-1', name: 'iPhone 15', qty: 1, price: 1500, cost: 1000, lineDiscount: 0 },
                { productId: 'prod-1', name: 'iPhone 15', qty: 2, price: 1500, cost: 1000, lineDiscount: 0 },
            ],
        });
        expect(isFullReturn(sale, new Map(), [{ productId: 'prod-1', qty: 1 }])).toBe(false);
        expect(isFullReturn(sale, new Map([['prod-1', 1]]), [{ productId: 'prod-1', qty: 2 }])).toBe(true);
    });
});

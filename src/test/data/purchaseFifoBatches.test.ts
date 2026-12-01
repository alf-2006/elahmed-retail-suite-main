// ============================================================
// Purchase invoices must create FIFO batches; stocktake edits sync batches
// ============================================================
import { describe, it, expect, beforeEach, vi } from 'vitest';

const incrementProductQuantity = vi.fn();

vi.mock('@/repositories/productRepository', async () => {
    const actual = await vi.importActual<typeof import('@/repositories/productRepository')>('@/repositories/productRepository');
    return {
        ...actual,
        getAllInventoryProducts: () => [{
            id: 'prod-1',
            name: 'iPhone 15',
            source: 'mobile',
            quantity: 10,
            costPrice: 40000,
            sellingPrice: 50000,
        }],
        incrementProductQuantity: (...args: unknown[]) => incrementProductQuantity(...args),
    };
});

import { addPurchaseInvoice, deletePurchaseInvoice, getPurchaseInvoices } from '@/data/purchaseInvoicesData';
import { getBatches, addBatch, invalidateBatchesCache } from '@/data/batchesData';
import { adjustBatchesForStockChange } from '@/services/batchStockSync';

function purchaseInvoice() {
    return {
        supplierName: 'مورد النور',
        supplierId: undefined,
        invoiceDate: '2026-12-01',
        totalAmount: 15000,
        paidAmount: 0,
        paymentMethod: 'credit' as const,
        items: [{
            id: 'line-1',
            productId: 'prod-1',
            productName: 'iPhone 15',
            quantity: 3,
            unitPrice: 5000,
            totalPrice: 15000,
        }],
        createdBy: 'admin',
    };
}

beforeEach(() => {
    localStorage.clear();
    invalidateBatchesCache();
    incrementProductQuantity.mockClear();
});

describe('purchase invoice stock → FIFO batches', () => {
    it('creates one batch per purchase line with the purchase cost', () => {
        const saved = addPurchaseInvoice(purchaseInvoice());
        const batches = getBatches().filter((b) => b.productId === 'prod-1');
        expect(batches).toHaveLength(1);
        expect(batches[0]).toMatchObject({
            quantity: 3,
            remainingQty: 3,
            costPrice: 5000,
            salePrice: 50000,
            inventoryType: 'mobile',
        });
        expect(saved.items[0].batchIds).toEqual([batches[0].id]);
        expect(incrementProductQuantity).toHaveBeenCalledWith('prod-1', 3);
    });

    it('removes exactly its own batches when the invoice is deleted', () => {
        const saved = addPurchaseInvoice(purchaseInvoice());
        const batchId = saved.items[0].batchIds?.[0];
        expect(batchId).toBeTruthy();

        deletePurchaseInvoice(saved.id);

        expect(getPurchaseInvoices()).toHaveLength(0);
        expect(getBatches().find((b) => b.id === batchId)).toBeUndefined();
        expect(incrementProductQuantity).toHaveBeenCalledWith('prod-1', -3);
    });
});

describe('adjustBatchesForStockChange', () => {
    const product = { id: 'prod-1', name: 'iPhone 15', source: 'mobile' as const, costPrice: 40000, sellingPrice: 50000 };

    it('adds a batch for a positive stocktake adjustment', () => {
        adjustBatchesForStockChange(product, 4, 'تسوية جرد');
        const batches = getBatches().filter((b) => b.productId === 'prod-1');
        expect(batches).toHaveLength(1);
        expect(batches[0].remainingQty).toBe(4);
        expect(batches[0].costPrice).toBe(40000);
    });

    it('consumes the oldest batch first for a negative adjustment', () => {
        const oldBatch = addBatch({
            productId: 'prod-1', inventoryType: 'mobile', productName: 'iPhone 15',
            costPrice: 30000, salePrice: 50000, quantity: 2, remainingQty: 2,
            purchaseDate: '2026-01-01', supplier: 'A', notes: '',
        });
        const newBatch = addBatch({
            productId: 'prod-1', inventoryType: 'mobile', productName: 'iPhone 15',
            costPrice: 35000, salePrice: 50000, quantity: 5, remainingQty: 5,
            purchaseDate: '2026-02-01', supplier: 'B', notes: '',
        });

        adjustBatchesForStockChange(product, -3, 'تسوية جرد');

        const batches = getBatches();
        expect(batches.find((b) => b.id === oldBatch.id)?.remainingQty).toBe(0);
        expect(batches.find((b) => b.id === newBatch.id)?.remainingQty).toBe(4);
    });

    it('ignores zero and non-finite deltas', () => {
        adjustBatchesForStockChange(product, 0, 'x');
        adjustBatchesForStockChange(product, Number.NaN, 'x');
        expect(getBatches()).toHaveLength(0);
    });
});

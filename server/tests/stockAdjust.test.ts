// ============================================================
// Stock adjustment — atomicity, audit trail and idempotency
// ============================================================

type ProductRow = { id: string; quantity: number; deletedAt: Date | null };
type MovementRow = {
    productId: string;
    type: string;
    quantityChange: number;
    previousQty: number;
    newQty: number;
    reason: string;
    referenceId: string | null;
    userId: string;
};

const state: { products: ProductRow[]; movements: MovementRow[] } = { products: [], movements: [] };

const tx = {
    product: {
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: { quantity: { increment: number } } }) => {
            const product = state.products.find((row) => row.id === where.id);
            if (!product) throw new Error('Record to update not found.');
            product.quantity += data.quantity.increment;
            return { ...product };
        }),
    },
    stockMovement: {
        findFirst: jest.fn(async ({ where }: { where: { productId: string; referenceId: string } }) => {
            return state.movements.find(
                (row) => row.productId === where.productId && row.referenceId === where.referenceId,
            ) ?? null;
        }),
        create: jest.fn(async ({ data }: { data: MovementRow }) => {
            state.movements.push({ ...data });
            return { ...data };
        }),
    },
};

const prismaMock = {
    product: {
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
            return state.products.find((row) => row.id === where.id) ?? null;
        }),
        // repository.findById بيستخدم findFirst عشان يفلتر المحذوف
        findFirst: jest.fn(async ({ where }: { where: { id: string; deletedAt?: null } }) => {
            const product = state.products.find((row) => row.id === where.id);
            if (!product) return null;
            if (where.deletedAt === null && product.deletedAt) return null;
            return { ...product };
        }),
        update: tx.product.update,
    },
    stockMovement: tx.stockMovement,
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
};

jest.mock('../src/lib/prisma.js', () => ({ __esModule: true, default: prismaMock }));
jest.mock('../src/lib/cache.js', () => ({
    __esModule: true,
    invalidateProductCache: jest.fn(async () => undefined),
    getProductCache: jest.fn(async () => null),
    setProductCache: jest.fn(async () => undefined),
}));

import { ProductRepository } from '../src/modules/products/repository';
import { ProductService } from '../src/modules/products/service';

beforeEach(() => {
    state.products = [{ id: 'p1', quantity: 10, deletedAt: null }];
    state.movements = [];
    jest.clearAllMocks();
});

describe('ProductRepository.adjustStockAtomic', () => {
    const repository = new ProductRepository();

    it('increments stock and records a movement with before/after', async () => {
        const result = await repository.adjustStockAtomic({ id: 'p1', quantity: 5, reason: 'جرد', userId: 'u1' });
        expect(result).toMatchObject({ previousQuantity: 10, newQuantity: 15, duplicate: false });
        expect(state.products[0].quantity).toBe(15);
        expect(state.movements).toHaveLength(1);
        expect(state.movements[0]).toMatchObject({
            type: 'manual_adjustment',
            quantityChange: 5,
            previousQty: 10,
            newQty: 15,
            reason: 'جرد',
            userId: 'u1',
        });
    });

    it('rejects a withdrawal that makes stock negative and rolls back', async () => {
        await expect(
            repository.adjustStockAtomic({ id: 'p1', quantity: -20, reason: 'تالف', userId: 'u1' }),
        ).rejects.toThrow('Insufficient stock');
        expect(state.movements).toHaveLength(0);
    });

    it('applies the same clientRequestId only once', async () => {
        const first = await repository.adjustStockAtomic({
            id: 'p1', quantity: 3, reason: 'جرد', userId: 'u1', clientRequestId: 'req-1',
        });
        const second = await repository.adjustStockAtomic({
            id: 'p1', quantity: 3, reason: 'جرد', userId: 'u1', clientRequestId: 'req-1',
        });
        expect(first).toMatchObject({ newQuantity: 13, duplicate: false });
        expect(second).toMatchObject({ newQuantity: 13, duplicate: true });
        expect(state.products[0].quantity).toBe(13);
        expect(state.movements).toHaveLength(1);
    });

    it('serializes concurrent adjustments without losing updates', async () => {
        await Promise.all([
            repository.adjustStockAtomic({ id: 'p1', quantity: 5, reason: 'أ', userId: 'u1' }),
            repository.adjustStockAtomic({ id: 'p1', quantity: 7, reason: 'ب', userId: 'u1' }),
        ]);
        expect(state.products[0].quantity).toBe(22);
        expect(state.movements).toHaveLength(2);
    });
});

describe('ProductService.adjustStock validation', () => {
    const service = new ProductService();

    it('rejects a zero adjustment', async () => {
        await expect(service.adjustStock('p1', 0, 'سبب', 'u1')).rejects.toThrow('non-zero integer');
    });

    it('rejects a fractional adjustment', async () => {
        await expect(service.adjustStock('p1', 1.5, 'سبب', 'u1')).rejects.toThrow('non-zero integer');
    });

    it('rejects a NaN adjustment', async () => {
        await expect(service.adjustStock('p1', Number.NaN, 'سبب', 'u1')).rejects.toThrow('non-zero integer');
    });

    it('rejects a missing reason', async () => {
        await expect(service.adjustStock('p1', 1, '   ', 'u1')).rejects.toThrow('Reason is required');
    });

    it('rejects a deleted product', async () => {
        state.products[0].deletedAt = new Date();
        await expect(service.adjustStock('p1', 1, 'سبب', 'u1')).rejects.toThrow('Product not found');
    });

    it('returns the real post-update quantity', async () => {
        const result = await service.adjustStock('p1', -4, 'تالف', 'u1', 'req-9');
        expect(result).toMatchObject({ newQuantity: 6, previousQuantity: 10, duplicate: false });
    });
});

import { describe, expect, it } from 'vitest';
import { resolvePosEnter, type PosScanItem } from '@/domain/posBarcode';

const p = (id: string, name: string, barcode: string | null, quantity: number): PosScanItem => ({ id, name, barcode, quantity });

const products: PosScanItem[] = [
    p('1', 'iPhone 15', 'MOB-111', 2),
    p('2', 'iPhone 15 Pro', 'MOB-222', 0),
    p('3', 'جراب', null, 5),
    p('4', 'iPhone 14', 'MOB-333', 1),
];

describe('resolvePosEnter', () => {
    it('adds the exact barcode match', () => {
        const r = resolvePosEnter('mob-111', products, products);
        expect(r.action).toBe('add');
        if (r.action === 'add') expect(r.product.id).toBe('1');
    });
    it('reports an out-of-stock barcode instead of adding another product', () => {
        const r = resolvePosEnter('MOB-222', products, products);
        expect(r.action).toBe('out_of_stock');
    });
    it('adds a single name match', () => {
        const r = resolvePosEnter('جراب', products, products);
        expect(r.action).toBe('add');
        if (r.action === 'add') expect(r.product.id).toBe('3');
    });
    it('does not silently add the first item when the barcode is unknown', () => {
        const r = resolvePosEnter('99999999', products, products);
        expect(r.action).toBe('not_found');
    });
    it('asks the cashier to choose when several products match', () => {
        const r = resolvePosEnter('iphone', products, products);
        expect(r).toEqual({ action: 'ambiguous', count: 2 });
    });

    it('prefers the in-stock row when the same barcode exists twice', () => {
        const dupes = [p('9', 'iPhone 15 Pro Max (used)', 'MOB-DUP', 0), p('10', 'iPhone 15 Pro Max', 'MOB-DUP', 2)];
        const r = resolvePosEnter('MOB-DUP', dupes, dupes);
        expect(r.action).toBe('add');
        if (r.action === 'add') expect(r.product.id).toBe('10');
    });
    it('still reports out of stock when every duplicate is empty', () => {
        const dupes = [p('9', 'A', 'MOB-DUP2', 0), p('10', 'B', 'MOB-DUP2', 0)];
        expect(resolvePosEnter('MOB-DUP2', dupes, dupes).action).toBe('out_of_stock');
    });
});

import { describe, expect, it } from 'vitest';
import { resolveDamagedProductId } from '@/domain/damagedProductLink';

const products = [
    { id: 'p1', name: 'شاشة Samsung A55', barcode: '6901234595001' },
    { id: 'p2', name: 'شاحن Samsung 25W', barcode: '6901234580001' },
    { id: 'p3', name: 'جراب', barcode: null },
];

describe('resolveDamagedProductId', () => {
    it('links by exact name even with extra spaces or different case', () => {
        expect(resolveDamagedProductId('  شاحن   Samsung 25W ', products)).toBe('p2');
    });

    it('links by barcode when provided', () => {
        expect(resolveDamagedProductId('اسم مختلف', products, '6901234595001')).toBe('p1');
    });

    it('prefers barcode over name', () => {
        expect(resolveDamagedProductId('شاحن Samsung 25W', products, '6901234595001')).toBe('p1');
    });

    it('does not link an unknown name', () => {
        expect(resolveDamagedProductId('منتج مش موجود', products)).toBeUndefined();
        expect(resolveDamagedProductId('', products)).toBeUndefined();
    });

    it('does not link when several products share the name', () => {
        const dupes = [...products, { id: 'p4', name: 'جراب', barcode: null }];
        expect(resolveDamagedProductId('جراب', dupes)).toBeUndefined();
    });
});

import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { CartProvider, useCart, type HeldInvoice } from '@/contexts/CartContext';

const makeProduct = (overrides = {}) => ({
    id: 'prod-1',
    name: 'iPhone 15',
    model: 'A2846',
    barcode: '123456789',
    category: 'mobiles',
    supplier: 'Apple',
    costPrice: 1000,
    sellingPrice: 1500,
    quantity: 10,
    minimumMarginPct: 10,
    createdAt: '2024-01-01',
    updatedAt: '2024-01-01',
    deletedAt: null,
    ...overrides,
});

function wrapper({ children }: { children: ReactNode }) {
    return <CartProvider>{children}</CartProvider>;
}

describe('CartContext getTotals', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('counts a line discount once per cart line and combines it with invoice discount', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        const product = makeProduct();

        act(() => {
            result.current.addToCart(product, 3);
            result.current.updateLineDiscount(product.id, 30);
            result.current.applyInvoiceDiscount(20);
        });

        const totals = result.current.getTotals();

        expect(totals.subtotal).toBe(4470);
        expect(totals.discount).toBe(50);
        expect(totals.total).toBe(4450);
        expect(totals.itemCount).toBe(3);
    });

    it('re-clamps the line discount when the quantity is reduced (no POS crash)', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        const product = makeProduct();
        act(() => {
            result.current.addToCart(product, 3);
            result.current.updateLineDiscount(product.id, 4500);
        });
        expect(result.current.cart[0].lineDiscount).toBe(4500);
        act(() => {
            result.current.updateCartItemQty(product.id, 1);
        });
        // 4500 كان أكبر من قيمة السطر بعد تقليل الكمية (1500) → يتقيّد
        expect(result.current.cart[0].lineDiscount).toBe(1500);
        expect(() => result.current.getTotals()).not.toThrow();
        expect(result.current.getTotals().total).toBe(0);
    });

    it('clamps the invoice discount to subtotal - cost when the cart changes', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        const expensive = makeProduct();
        const cheap = makeProduct({ id: 'prod-2', sellingPrice: 100, costPrice: 90 });
        act(() => {
            result.current.addToCart(expensive, 1);
            result.current.addToCart(cheap, 1);
            result.current.applyInvoiceDiscount(500);
        });
        // السقف = (1500 + 100) - (1000 + 90) = 510
        expect(result.current.getTotals().discount).toBe(500);

        act(() => {
            result.current.removeFromCart(expensive.id);
        });
        // السقف الجديد 10 فقط، خصم 500 لازم يتقيّد
        expect(result.current.getTotals().discount).toBe(10);
        expect(result.current.getTotals().total).toBe(90);
    });
});

describe('CartContext held invoices', () => {
    beforeEach(() => {
        localStorage.clear();
    });
    it('restoring a held invoice keeps the current cart as another held invoice', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        const product = makeProduct();
        act(() => {
            result.current.addToCart(product, 2);
            result.current.holdInvoice('cust-1', undefined, undefined, 'أحمد');
        });
        expect(result.current.cart).toHaveLength(0);
        const heldId = result.current.heldInvoices[0].id;

        act(() => {
            result.current.addToCart(product, 1);
        });
        let restored: HeldInvoice | undefined;
        act(() => {
            restored = result.current.restoreInvoice(heldId) ?? undefined;
        });
        console.log('DBG', JSON.stringify(restored), JSON.stringify(result.current.cart), JSON.stringify(result.current.heldInvoices));
        expect(restored?.customer).toBe('cust-1');
        expect(restored?.customerName).toBe('أحمد');
        expect(result.current.cart[0].qty).toBe(2);
        expect(result.current.heldInvoices).toHaveLength(1);
        expect(result.current.heldInvoices[0].cart[0].qty).toBe(1);
    });
});

import { act, render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { CartProvider, useCart, type HeldInvoice } from '@/contexts/CartContext';
import { STORAGE_KEYS } from '@/config';
import { vi } from 'vitest';
import * as productRepository from '@/repositories/productRepository';

vi.mock('@/repositories/productRepository', () => ({
    getAllInventoryProducts: vi.fn(() => []),
}));
const mockedInventory = vi.mocked(productRepository.getAllInventoryProducts);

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

describe('CartContext session-only customer draft', () => {
    it('retains a customer in the same scope but never inherits it in another session', () => {
        localStorage.clear();
        let current!: ReturnType<typeof useCart>;
        function Probe() { current = useCart(); return null; }
        const tree = (scope: string | null) => <CartProvider customerScope={scope}><Probe /></CartProvider>;
        const { rerender } = render(tree('cashier-a'));
        act(() => current.setSelectedCustomer({ id: 'temporary-customer', name: 'عميل مسودة' }));
        rerender(tree('cashier-a'));
        expect(current.selectedCustomer.id).toBe('temporary-customer');
        rerender(tree(null));
        expect(current.selectedCustomer.id).toBe('__cash__');
        rerender(tree('cashier-b'));
        expect(current.selectedCustomer.id).toBe('__cash__');
        rerender(tree('cashier-a'));
        expect(current.selectedCustomer.id).toBe('__cash__');
    });
});

describe('CartContext getTotals', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('counts a line discount once per cart line and combines it with invoice discount', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        const product = makeProduct();

        act(() => {
            result.current.addToCart(product, 3);
        });
        act(() => {
            result.current.updateLineDiscount(result.current.cart[0].lineId, 30);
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
        });
        act(() => {
            result.current.updateLineDiscount(result.current.cart[0].lineId, 4500);
        });
        expect(result.current.cart[0].lineDiscount).toBe(4500);
        act(() => {
            result.current.updateCartItemQty(result.current.cart[0].lineId, 1);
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
            result.current.removeFromCart(result.current.cart.find(item => item.product.id === expensive.id)!.lineId);
        });
        // السقف الجديد 10 فقط، خصم 500 لازم يتقيّد
        expect(result.current.getTotals().discount).toBe(10);
        expect(result.current.getTotals().total).toBe(90);
    });
});

describe('CartContext live stock and discount persistence', () => {
    beforeEach(() => {
        localStorage.clear();
        mockedInventory.mockReturnValue([]);
    });

    it('caps the quantity using the live stock, not the stale product snapshot', () => {
        const product = makeProduct({ quantity: 10 });
        // المخزون الحقيقي اتقل لـ 2 بعد ما المنتج اتحط في السلة
        mockedInventory.mockReturnValue([makeProduct({ quantity: 2 })]);
        const { result } = renderHook(() => useCart(), { wrapper });
        act(() => {
            result.current.addToCart(product, 5);
        });
        expect(result.current.cart[0].qty).toBe(2);
        act(() => {
            result.current.updateCartItemQty(result.current.cart[0].lineId, 9);
        });
        expect(result.current.cart[0].qty).toBe(2);
    });

    it('never lets a cart line exceed the global quantity limit', () => {
        const product = makeProduct({ quantity: 999999999 });
        mockedInventory.mockReturnValue([makeProduct({ quantity: 999999999 })]);
        const { result } = renderHook(() => useCart(), { wrapper });
        act(() => {
            result.current.addToCart(product, 999999999);
        });
        expect(result.current.cart[0].qty).toBeLessThanOrEqual(100000);
    });

    it('restores the invoice discount after a reload', () => {
        const product = makeProduct();
        const first = renderHook(() => useCart(), { wrapper });
        act(() => {
            first.result.current.addToCart(product, 3);
            first.result.current.applyInvoiceDiscount(100);
        });
        expect(first.result.current.invoiceDiscount).toBe(100);
        first.unmount();

        const second = renderHook(() => useCart(), { wrapper });
        expect(second.result.current.cart).toHaveLength(1);
        expect(second.result.current.invoiceDiscount).toBe(100);
        expect(second.result.current.getTotals().discount).toBe(100);
    });
});

describe('CartContext role discount limits', () => {
    beforeEach(() => {
        localStorage.clear();
        mockedInventory.mockReturnValue([]);
    });

    it('caps invoice discounts for employees at 5%', () => {
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'u1', role: 'employee' }));
        const { result } = renderHook(() => useCart(), { wrapper });
        act(() => {
            result.current.addToCart(makeProduct(), 3); // 4500
            result.current.applyInvoiceDiscount(500);
        });
        // 5% من 4500 = 225
        expect(result.current.invoiceDiscount).toBe(225);
        expect(result.current.discountWarning).toContain('خصم الفاتورة');
    });

    it('caps line discounts for employees at 10%', () => {
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'u1', role: 'employee' }));
        const { result } = renderHook(() => useCart(), { wrapper });
        act(() => {
            result.current.addToCart(makeProduct(), 1); // 1500
        });
        act(() => {
            result.current.updateLineDiscount(result.current.cart[0].lineId, 900);
        });
        expect(result.current.cart[0].lineDiscount).toBe(150);
    });

    it('lets owners apply any discount', () => {
        localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify({ id: 'u1', role: 'owner' }));
        const { result } = renderHook(() => useCart(), { wrapper });
        act(() => {
            result.current.addToCart(makeProduct(), 3);
            result.current.applyInvoiceDiscount(500);
        });
        expect(result.current.invoiceDiscount).toBe(500);
        expect(result.current.discountWarning).toBeNull();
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

describe('CartContext money limit', () => {
    beforeEach(() => {
        localStorage.clear();
    });
    it('caps the quantity so a single line never exceeds MAX_MONEY_AMOUNT and warns the cashier', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        // سعر 20 مليون → أقصى كمية 5 (100 مليون) رغم أن المخزون 10
        const pricey = makeProduct({ sellingPrice: 20_000_000, costPrice: 18_000_000, quantity: 10 });
        act(() => {
            result.current.addToCart(pricey, 9);
        });
        expect(result.current.cart[0].qty).toBe(5);
        expect(result.current.cart[0].qty * pricey.sellingPrice).toBeLessThanOrEqual(100_000_000);
        expect(result.current.cartWarning).toContain('اتقيّدت');
        act(() => {
            result.current.dismissCartWarning();
        });
        expect(result.current.cartWarning).toBeNull();
    });
    it('warns when updating a quantity above the money cap', () => {
        const { result } = renderHook(() => useCart(), { wrapper });
        const pricey = makeProduct({ sellingPrice: 30_000_000, costPrice: 25_000_000, quantity: 10 });
        act(() => {
            result.current.addToCart(pricey, 1);
        });
        act(() => {
            result.current.updateCartItemQty(result.current.cart[0].lineId, 8);
        });
        expect(result.current.cart[0].qty).toBe(3);
        expect(result.current.cartWarning).toBeTruthy();
    });
});

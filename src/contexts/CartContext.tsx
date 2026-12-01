// ============================================================
// Cart Context — Global State for Shopping Cart
// ============================================================

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { CartItem, Product } from '@/domain/types';
import { getCartTotals } from '@/services/saleService';
import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { maxSellableQty } from '@/domain/posStock';
import {
    clampLineDiscount,
    clampInvoiceDiscount,
    maxInvoiceDiscountForCart,
} from '@/domain/cartDiscount';

interface CartTotals {
    subtotal: number;
    discount: number;
    total: number;
    itemCount: number;
}

interface CartContextType {
    cart: CartItem[];
    addToCart: (product: Product, qty?: number) => void;
    removeFromCart: (productId: string) => void;
    updateCartItemQty: (productId: string, qty: number) => void;
    updateLineDiscount: (productId: string, discount: number) => void;
    clearCart: () => void;
    invoiceDiscount: number;
    applyInvoiceDiscount: (discount: number) => void;
    getTotals: () => CartTotals;
    heldInvoices: HeldInvoice[];
    holdInvoice: (customer?: string, notes?: string, discount?: number) => void;
    restoreInvoice: (invoiceId: string) => void;
    removeHeldInvoice: (invoiceId: string) => void;
}

export interface HeldInvoice {
    id: string;
    cart: CartItem[];
    customer?: string;
    notes?: string;
    discount: number;
    heldAt: string;
}

const CART_KEY = STORAGE_KEYS.CURRENT_CART;
const HELD_INVOICES_KEY = STORAGE_KEYS.HELD_INVOICES;

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [cart, setCart] = useState<CartItem[]>(() => getStorageItem(CART_KEY, []));
    const [heldInvoices, setHeldInvoices] = useState<HeldInvoice[]>(() => getStorageItem(HELD_INVOICES_KEY, []));
    const [invoiceDiscount, setInvoiceDiscount] = useState(0);

    // Persist cart to localStorage
    useEffect(() => {
        setStorageItem(CART_KEY, cart);
    }, [cart]);

    // أي تغيير في السلة (حذف صنف، تقليل كمية، استرجاع فاتورة معلقة) لازم
    // يعيد تقييد خصم الفاتورة حتى لا يُسجَّل بيع بأقل من التكلفة أو بصفر.
    useEffect(() => {
        setInvoiceDiscount(prev => {
            const max = maxInvoiceDiscountForCart(cart);
            return prev > max ? max : prev;
        });
    }, [cart]);

    // Persist held invoices
    useEffect(() => {
        setStorageItem(HELD_INVOICES_KEY, heldInvoices);
    }, [heldInvoices]);

    /** Read the live «منع البيع بدون مخزون» setting (enabled by default). */
    const isStockBlockEnabled = (): boolean => {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed?.blockSaleWithoutStock !== false;
        } catch {
            return true;
        }
    };

    // Never allow the cart to exceed the live stock quantity — unless the shop
    // turned the "block sale without stock" guard off.
    const availableQty = (product: Product) => maxSellableQty(product.quantity, isStockBlockEnabled());

    const addToCart = useCallback((product: Product, qty: number = 1) => {
        const available = availableQty(product);
        if (available <= 0) return;
        setCart(prev => {
            const existing = prev.find(item => item.product.id === product.id);
            if (existing) {
                return prev.map(item =>
                    item.product.id === product.id
                        ? { ...item, qty: Math.min(available, item.qty + qty) }
                        : item
                );
            }
            return [...prev, { product, qty: Math.min(available, qty), lineDiscount: 0 }];
        });
    }, []);

    const removeFromCart = useCallback((productId: string) => {
        setCart(prev => prev.filter(item => item.product.id !== productId));
    }, []);

    const updateCartItemQty = useCallback((productId: string, qty: number) => {
        if (qty <= 0) {
            setCart(prev => prev.filter(item => item.product.id !== productId));
        } else {
            setCart(prev =>
                prev.map(item =>
                    item.product.id === productId
                        ? {
                            ...item,
                            qty: Math.min(qty, availableQty(item.product)),
                            // تقليل الكمية قد يجعل خصم السطر أكبر من قيمة السطر
                            // → calcLineTotal كان يرمي استثناء ويسقط الصفحة.
                            lineDiscount: clampLineDiscount(item.lineDiscount || 0, {
                                product: item.product,
                                qty: Math.min(qty, availableQty(item.product)),
                            }),
                        }
                        : item
                )
            );
        }
    }, []);

    const updateLineDiscount = useCallback((productId: string, discount: number) => {
        setCart(prev =>
            prev.map(item => {
                if (item.product.id === productId) {
                    // Prevent UI crash by clamping discount to the maximum possible line total (Domain constraint)
                    return { ...item, lineDiscount: clampLineDiscount(discount, item) };
                }
                return item;
            })
        );
    }, []);

    const clearCart = useCallback(() => {
        setCart([]);
        setInvoiceDiscount(0);
    }, []);

    const applyInvoiceDiscount = useCallback((discount: number) => {
        // التقييد الفعلي بيحصل في useEffect أعلاه بعد ما السلة تستقر،
        // لأن الـ cart هنا قد يكون نسخة قديمة لو الخصم اتطبق في نفس
        // الدورة مع إضافة/تعديل صنف.
        setInvoiceDiscount(Number.isFinite(discount) ? Math.max(0, discount) : 0);
    }, []);

    const getTotals = useCallback((): CartTotals => {
        // القيمة المكتوبة قد تتجاوز الحد لدورة عرض واحدة قبل أن يطبّق
        // useEffect التقييد؛ calcCartTotals الآن يرفض ذلك صراحةً، فنقيّد هنا
        // حتى لا تسقط شاشة الكاشير أثناء الكتابة.
        const safeDiscount = Math.min(Math.max(invoiceDiscount, 0), maxInvoiceDiscountForCart(cart));
        const totals = getCartTotals(cart, Number.isFinite(safeDiscount) ? safeDiscount : 0);
        const lineDiscountTotal = cart.reduce((sum, item) => sum + (item.lineDiscount || 0), 0);
        return {
            subtotal: totals.subtotal,
            discount: invoiceDiscount + lineDiscountTotal,
            total: totals.total,
            itemCount: cart.reduce((count, item) => count + item.qty, 0)
        };
    }, [cart, invoiceDiscount]);

    const holdInvoice = useCallback((
        customer?: string,
        notes?: string,
        discount?: number
    ) => {
        const invoice: HeldInvoice = {
            id: Date.now().toString(),
            cart: [...cart],
            customer,
            notes,
            discount: discount ?? invoiceDiscount,
            heldAt: new Date().toISOString(),
        };
        setHeldInvoices(prev => [...prev, invoice]);
        clearCart();
    }, [cart, invoiceDiscount, clearCart]);

    const restoreInvoice = useCallback((invoiceId: string) => {
        const invoice = heldInvoices.find(h => h.id === invoiceId);
        if (invoice) {
            setCart(invoice.cart);
            // فاتورة معلقة قديمة قد تحتوي خصماً أكبر من قيمة السلة الحالية
            setInvoiceDiscount(clampInvoiceDiscount(invoice.discount, invoice.cart));
            setHeldInvoices(prev => prev.filter(h => h.id !== invoiceId));
        }
    }, [heldInvoices]);

    const removeHeldInvoice = useCallback((invoiceId: string) => {
        setHeldInvoices(prev => prev.filter(h => h.id !== invoiceId));
    }, []);

    return (
        <CartContext.Provider
            value={{
                cart,
                addToCart,
                removeFromCart,
                updateCartItemQty,
                updateLineDiscount,
                clearCart,
                invoiceDiscount,
                applyInvoiceDiscount,
                getTotals,
                heldInvoices,
                holdInvoice,
                restoreInvoice,
                removeHeldInvoice,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};

export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) {
        throw new Error('useCart must be used within CartProvider');
    }
    return context;
};

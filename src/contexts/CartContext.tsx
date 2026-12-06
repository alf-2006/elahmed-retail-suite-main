// ============================================================
// Cart Context — Global State for Shopping Cart
// ============================================================

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { CartItem, CartLine, Product } from '@/domain/types';
import { identifyCartLines, sameScanSnapshot } from '@/domain/cartLine';
import { getCartTotals } from '@/services/saleService';
import { AUTH_LOGOUT_EVENT, CART_MIGRATION_AUTHORIZED_EVENT, STORAGE_KEYS } from '@/config';
import { getStorageItem, removeStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { maxSellableQty } from '@/domain/posStock';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';
import { getDiscountLimits, maxDiscountAmount } from '@/domain/discount';
import type { UserRole } from '@/domain/types';
import { getAllInventoryProducts } from '@/repositories/productRepository';
import { CASH_CUSTOMER, type SelectedCustomer } from '@/domain/posCustomers';
import { useAuth } from '@/contexts/AuthContext';
import { canUseLicensedFeatures } from '@/domain/licensing';
import { getLicenseState } from '@/data/licenseData';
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
    cart: CartLine[];
    selectedCustomer: SelectedCustomer;
    setSelectedCustomer: (customer: SelectedCustomer) => void;
    addToCart: (product: Product, qty?: number) => void;
    removeFromCart: (lineId: string) => void;
    updateCartItemQty: (lineId: string, qty: number) => void;
    updateLineDiscount: (lineId: string, discount: number) => void;
    clearCart: () => void;
    invoiceDiscount: number;
    applyInvoiceDiscount: (discount: number) => void;
    /** تحذير آخر خصم اتقيّد بسبب صلاحيات الدور (يُعرض toast ثم يُمسح). */
    discountWarning: string | null;
    dismissDiscountWarning: () => void;
    /** تحذير آخر إضافة اتقيّدت بحد قيمة الفاتورة/الصنف (يُعرض toast ثم يُمسح). */
    cartWarning: string | null;
    dismissCartWarning: () => void;
    getTotals: () => CartTotals;
    heldInvoices: HeldInvoice[];
    holdInvoice: (customerId?: string, notes?: string, discount?: number, customerName?: string) => void;
    restoreInvoice: (invoiceId: string) => HeldInvoice | null;
    removeHeldInvoice: (invoiceId: string) => void;
}

export interface HeldInvoice {
    id: string;
    cart: CartItem[];
    customer?: string;
    customerName?: string;
    notes?: string;
    discount: number;
    heldAt: string;
}

const CART_KEY = STORAGE_KEYS.CURRENT_CART;
const HELD_INVOICES_KEY = STORAGE_KEYS.HELD_INVOICES;
// خصم الفاتورة كان بيتصفّر مع كل إعادة تحميل رغم إن السلة بتتحفظ،
// فالكاشير بيرجع يلاقي فاتورة بخصم كامل تاني بعد refresh.
const INVOICE_DISCOUNT_KEY = STORAGE_KEYS.INVOICE_DISCOUNT;

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: ReactNode; customerScope?: string | null; persistMigrations?: boolean }> = ({ children, customerScope, persistMigrations = true }) => {
    // Session-only draft context survives LicenseGate unmounting POS, not app restart.
    // Do not persist customer identity into a machine-wide cart or inherit it on logout.
    const [customerDraft, setCustomerDraft] = useState<{ scope: typeof customerScope; customer: SelectedCustomer }>({ scope: customerScope, customer: CASH_CUSTOMER });
    const selectedCustomer = customerDraft.scope === customerScope ? customerDraft.customer : CASH_CUSTOMER;
    const setSelectedCustomer = useCallback((customer: SelectedCustomer) => {
        setCustomerDraft({ scope: customerScope, customer });
    }, [customerScope]);
    useEffect(() => {
        setCustomerDraft({ scope: customerScope, customer: CASH_CUSTOMER });
    }, [customerScope]);
    const cartNeedsMigration = useRef(false);
    const [cart, setCart] = useState<CartLine[]>(() => {
        const persisted = getStorageItem<CartItem[]>(CART_KEY, []);
        const identified = identifyCartLines(persisted);
        cartNeedsMigration.current = persisted.some((item, index) => item.lineId !== identified[index]?.lineId);
        return identified;
    });
    const heldInvoicesNeedMigration = useRef(false);
    const [heldInvoices, setHeldInvoices] = useState<HeldInvoice[]>(() =>
        getStorageItem<HeldInvoice[]>(HELD_INVOICES_KEY, []).map(invoice => {
            const identified = identifyCartLines(invoice.cart);
            if (invoice.cart.some((item, index) => item.lineId !== identified[index]?.lineId)) {
                heldInvoicesNeedMigration.current = true;
            }
            return { ...invoice, cart: identified };
        }));
    const [invoiceDiscount, setInvoiceDiscount] = useState(() => {
        const saved = Number(getStorageItem<number>(INVOICE_DISCOUNT_KEY, 0));
        return Number.isFinite(saved) && saved > 0 ? saved : 0;
    });
    // This provider must stay above LicenseGate to preserve the in-session
    // draft. Hydration is a read, not an edit: do not rewrite/delete its storage
    // just because the gate is still verifying or storage is unavailable.
    const persistedCart = useRef<CartLine[] | null>(cartNeedsMigration.current ? null : cart);
    const persistedDiscount = useRef(invoiceDiscount);
    const persistedHeld = useRef<HeldInvoice[] | null>(heldInvoicesNeedMigration.current ? null : heldInvoices);
    // تعليق فاتورة فور إضافة صنف كان يستخدم نسخة render القديمة من السلة
    // فيعلّق سلة فارغة؛ نقرأ دائمًا آخر قيمة من ref.
    const cartRef = useRef(cart);
    const discountRef = useRef(invoiceDiscount);
    cartRef.current = cart;
    discountRef.current = invoiceDiscount;
    // كل تحديث للسلة يمر من هنا ويحدّث ref فورًا، لأن setCart لا يغيّر
    // ref.current قبل إعادة الرندر التالية (تعليق فاتورة في نفس اللحظة).
    const applyCart = useCallback((updater: (prev: CartLine[]) => CartLine[]) => {
        const next = updater(cartRef.current);
        cartRef.current = next;
        setCart(next);
    }, []);

    // Persist cart to localStorage
    useEffect(() => {
        if (persistedCart.current === cart) return;
        if (!persistMigrations && cartNeedsMigration.current) return;
        if (cart.length === 0) {
            removeStorageItem(CART_KEY);
        } else {
            setStorageItem(CART_KEY, cart);
        }
        persistedCart.current = cart;
    }, [cart, persistMigrations]);

    // Persist the invoice-level discount together with the cart so a reload
    // restores the same total instead of silently dropping the discount.
    useEffect(() => {
        if (persistedDiscount.current === invoiceDiscount) return;
        if (invoiceDiscount <= 0) {
            removeStorageItem(INVOICE_DISCOUNT_KEY);
        } else {
            setStorageItem(INVOICE_DISCOUNT_KEY, invoiceDiscount);
        }
        persistedDiscount.current = invoiceDiscount;
    }, [invoiceDiscount]);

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
        if (persistedHeld.current === heldInvoices) return;
        if (!persistMigrations && heldInvoicesNeedMigration.current) return;
        setStorageItem(HELD_INVOICES_KEY, heldInvoices);
        persistedHeld.current = heldInvoices;
    }, [heldInvoices, persistMigrations]);

    useEffect(() => {
        if (persistMigrations) return;
        const authorizeMigration = () => {
            if (cartNeedsMigration.current) {
                setStorageItem(CART_KEY, cartRef.current);
                persistedCart.current = cartRef.current;
                cartNeedsMigration.current = false;
            }
            if (heldInvoicesNeedMigration.current) {
                setStorageItem(HELD_INVOICES_KEY, heldInvoices);
                persistedHeld.current = heldInvoices;
                heldInvoicesNeedMigration.current = false;
            }
        };
        window.addEventListener(CART_MIGRATION_AUTHORIZED_EVENT, authorizeMigration);
        return () => window.removeEventListener(CART_MIGRATION_AUTHORIZED_EVENT, authorizeMigration);
    }, [heldInvoices, persistMigrations]);

    /** Read the live «منع البيع بدون مخزون» setting (enabled by default). */
    const isStockBlockEnabled = useCallback((): boolean => {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed?.blockSaleWithoutStock !== false;
        } catch {
            return true;
        }
    }, []);

    const [discountWarning, setDiscountWarning] = useState<string | null>(null);
    const dismissDiscountWarning = useCallback(() => setDiscountWarning(null), []);
    const [cartWarning, setCartWarning] = useState<string | null>(null);
    const dismissCartWarning = useCallback(() => setCartWarning(null), []);

    /** دور المستخدم الحالي لتقييد الخصومات حسب الصلاحيات. */
    const currentDiscountRole = useCallback((): UserRole => {
        try {
            const stored = getStorageItem<{ role?: UserRole } | null>(STORAGE_KEYS.AUTH_USER, null);
            return stored?.role ?? 'owner';
        } catch {
            return 'owner';
        }
    }, []);

    /** يقص الخصم لو أكبر من حد الدور ويرجع رسالة تحذير، أو null لو مسموح. */
    const enforceDiscountLimit = useCallback((requested: number, base: number, kind: 'line' | 'invoice'): { value: number; warning: string | null } => {
        if (!Number.isFinite(requested) || requested <= 0 || !Number.isFinite(base) || base <= 0) {
            return { value: Number.isFinite(requested) ? Math.max(0, requested) : 0, warning: null };
        }
        const role = currentDiscountRole();
        const limit = maxDiscountAmount(base, role, kind);
        if (requested > limit + 0.001) {
            const pct = kind === 'line' ? getDiscountLimits(role).maxLinePct : getDiscountLimits(role).maxInvoicePct;
            const label = kind === 'line' ? 'خصم الصنف' : 'خصم الفاتورة';
            return {
                value: limit,
                warning: `${label} اتقيّد عند ${limit.toLocaleString('ar-EG')} ج.م (${pct}%) حسب صلاحيات دورك.`,
            };
        }
        return { value: requested, warning: null };
    }, [currentDiscountRole]);

    // Never allow the cart to exceed the live stock quantity — unless the shop
    // turned the "block sale without stock" guard off.
    const availableQty = useCallback((product: Product, otherLineQty = 0) => {
        // الكمية في نسخة المنتج المضافة للسلة بتبقى قديمة بعد أي تعديل مخزون
        // من صفحة تانية؛ نقرأ الكمية الحقيقية من المخزون قبل تحديد السقف.
        let liveQuantity = product.quantity;
        try {
            const live = getAllInventoryProducts().find(p => p.id === product.id);
            if (live && Number.isFinite(live.quantity)) liveQuantity = live.quantity;
        } catch {
            liveQuantity = product.quantity;
        }
        const stockCap = Math.min(MAX_ITEM_QUANTITY,
            Math.max(0, maxSellableQty(liveQuantity, isStockBlockEnabled()) - otherLineQty));
        // حد قيمة الصنف: أقصى كمية يسمح بها سعر الوحدة دون تجاوز MAX_MONEY_AMOUNT
        // حتى لا تسقط الفاتورة عند الحفظ برسالة حد مالي غير مفهومة للكاشير.
        const price = Number(product.sellingPrice);
        if (Number.isFinite(price) && price > 0) {
            return Math.min(stockCap, Math.floor(MAX_MONEY_AMOUNT / price));
        }
        return stockCap;
    }, [isStockBlockEnabled]);

    const addToCart = useCallback((product: Product, qty: number = 1) => {
        applyCart(prev => {
            // A scan has no discount. Merge only a matching, undiscounted
            // snapshot; never reprice or combine distinct historical discounts.
            const existing = prev.find(item => !item.lineDiscount && sameScanSnapshot(item.product, product));
            const others = prev.reduce((sum, item) => sum +
                (item.product.id === product.id && item.lineId !== existing?.lineId ? item.qty : 0), 0);
            const available = availableQty(product, others);
            const requested = Math.max(1, Math.floor(Number.isFinite(qty) ? qty : 1));
            const requestedTotal = (existing?.qty ?? 0) + requested;
            if (requestedTotal > available) {
                setCartWarning(`كمية "${product.name}" اتقيّدت عند ${available.toLocaleString('ar-EG')} — الحد الأقصى للمخزون أو لقيمة الفاتورة.`);
            }
            // A scan cannot silently shrink a stale draft after stock changes.
            if (available <= (existing?.qty ?? 0)) return prev;
            if (existing) {
                return prev.map(item =>
                    item.lineId === existing.lineId
                        ? { ...item, qty: Math.min(available, requestedTotal) }
                        : item
                );
            }
            return identifyCartLines([...prev, { product: { ...product }, qty: Math.min(available, requested), lineDiscount: 0 }]);
        });
    }, [applyCart, availableQty]);

    const removeFromCart = useCallback((lineId: string) => {
        applyCart(prev => prev.filter(item => item.lineId !== lineId));
    }, [applyCart]);

    const updateCartItemQty = useCallback((lineId: string, qty: number) => {
        if (!Number.isFinite(qty)) return;
        if (qty <= 0) {
            removeFromCart(lineId);
        } else {
            applyCart(prev => {
                const selected = prev.find(item => item.lineId === lineId);
                if (!selected) return prev;
                const others = prev.reduce((sum, item) => sum +
                    (item.product.id === selected.product.id && item.lineId !== lineId ? item.qty : 0), 0);
                const requested = Math.max(1, Math.floor(qty));
                const cappedQty = Math.min(requested, availableQty(selected.product, others));
                if (cappedQty < requested) {
                    setCartWarning(`كمية "${selected.product.name}" اتقيّدت عند ${cappedQty.toLocaleString('ar-EG')} — الحد الأقصى للمخزون أو لقيمة الفاتورة.`);
                }
                if (cappedQty <= 0) return prev.filter(item => item.lineId !== lineId);
                return prev.map(item => item.lineId !== lineId ? item : {
                    ...item,
                    qty: cappedQty,
                    lineDiscount: clampLineDiscount(item.lineDiscount || 0, { product: item.product, qty: cappedQty }),
                });
            });
        }
    }, [applyCart, availableQty, removeFromCart]);

    const updateLineDiscount = useCallback((lineId: string, discount: number) => {
        applyCart(prev =>
            prev.map(item => {
                if (item.lineId === lineId) {
                    const lineTotal = item.qty * item.product.sellingPrice;
                    const capped = enforceDiscountLimit(discount, lineTotal, 'line');
                    if (capped.warning) setDiscountWarning(capped.warning);
                    // Prevent UI crash by clamping discount to the maximum possible line total (Domain constraint)
                    return { ...item, lineDiscount: clampLineDiscount(capped.value, item) };
                }
                return item;
            })
        );
    }, [applyCart, enforceDiscountLimit]);

    const clearCart = useCallback(() => {
        applyCart(() => []);
        setInvoiceDiscount(0);
        setSelectedCustomer(CASH_CUSTOMER);
    }, [applyCart, setSelectedCustomer]);

    // AuthProvider stays independent from CartContext. The event lets logout
    // clear both React state and persisted cart-only values in the same SPA.
    useEffect(() => {
        const handleLogout = () => {
            clearCart();
            removeStorageItem(CART_KEY);
            removeStorageItem(INVOICE_DISCOUNT_KEY);
        };
        window.addEventListener(AUTH_LOGOUT_EVENT, handleLogout);
        return () => window.removeEventListener(AUTH_LOGOUT_EVENT, handleLogout);
    }, [clearCart]);

    const applyInvoiceDiscount = useCallback((discount: number) => {
        // التقييد الفعلي بيحصل في useEffect أعلاه بعد ما السلة تستقر،
        // لأن الـ cart هنا قد يكون نسخة قديمة لو الخصم اتطبق في نفس
        // الدورة مع إضافة/تعديل صنف.
        const subtotal = cartRef.current.reduce((sum, item) => sum + item.qty * item.product.sellingPrice, 0);
        const capped = enforceDiscountLimit(Number.isFinite(discount) ? discount : 0, subtotal, 'invoice');
        if (capped.warning) setDiscountWarning(capped.warning);
        setInvoiceDiscount(capped.value);
    }, [enforceDiscountLimit]);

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
        discount?: number,
        customerName?: string,
    ) => {
        const latestCart = [...cartRef.current];
        if (latestCart.length === 0) return;
        const invoice: HeldInvoice = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            cart: latestCart,
            customer,
            customerName,
            notes,
            discount: discount ?? discountRef.current,
            heldAt: new Date().toISOString(),
        };
        setHeldInvoices(prev => [...prev, invoice]);
        clearCart();
    }, [clearCart]);

    const restoreInvoice = useCallback((invoiceId: string): HeldInvoice | null => {
        const invoice = heldInvoices.find(h => h.id === invoiceId);
        if (!invoice) return null;
        // استرجاع فاتورة معلقة كان يمسح السلة الحالية بصمت ويضيع أصنافًا
        // اختارها الكاشير؛ نحفظها معلقة أولًا بدل إتلافها.
        const currentCart = [...cartRef.current];
        setHeldInvoices(prev => {
            const remaining = prev.filter(h => h.id !== invoiceId);
            if (currentCart.length === 0) return remaining;
            return [
                ...remaining,
                {
                    id: `${Date.now()}-current`,
                    cart: currentCart,
                    discount: discountRef.current,
                    heldAt: new Date().toISOString(),
                    notes: 'سلة سابقة أُجلت تلقائيًا عند استرجاع فاتورة معلقة',
                },
            ];
        });
        applyCart(() => identifyCartLines(invoice.cart));
        // فاتورة معلقة قديمة قد تحتوي خصماً أكبر من قيمة السلة الحالية
        setInvoiceDiscount(clampInvoiceDiscount(invoice.discount, invoice.cart));
        return invoice;
    }, [applyCart, heldInvoices]);

    const removeHeldInvoice = useCallback((invoiceId: string) => {
        setHeldInvoices(prev => prev.filter(h => h.id !== invoiceId));
    }, []);

    return (
        <CartContext.Provider
            value={{
                cart,
                selectedCustomer,
                setSelectedCustomer,
                addToCart,
                removeFromCart,
                updateCartItemQty,
                updateLineDiscount,
                clearCart,
                invoiceDiscount,
                applyInvoiceDiscount,
                discountWarning,
                dismissDiscountWarning,
                cartWarning,
                dismissCartWarning,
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

/** Keep only draft customer identity scoped to the current authenticated session. */
export const SessionCartProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { user } = useAuth();
    const [migrationAuthorized] = useState(() => {
        try {
            return canUseLicensedFeatures(getLicenseState());
        } catch {
            return false;
        }
    });
    return <CartProvider customerScope={user?.id ?? null} persistMigrations={migrationAuthorized}>{children}</CartProvider>;
};

export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) {
        throw new Error('useCart must be used within CartProvider');
    }
    return context;
};

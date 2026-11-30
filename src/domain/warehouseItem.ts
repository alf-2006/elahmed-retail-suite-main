import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from './money';

const MONEY_LIMIT_LABEL = MAX_MONEY_AMOUNT.toLocaleString('en-US');
const QUANTITY_LIMIT_LABEL = MAX_ITEM_QUANTITY.toLocaleString('en-US');

/**
 * Validation shared by the warehouse form and its tests.
 * The form only required a name, so items could be saved with no category
 * (breaking the category filter/totals), zero/negative quantities or a
 * negative cost price.
 */
export const WAREHOUSE_TEXT_LIMITS = {
    name: 100,
    category: 50,
    notes: 1000,
} as const;
export interface WarehouseItemInput {
    name: string;
    category: string;
    quantity: number;
    costPrice: number;
    notes?: string;
}

export interface WarehouseItemErrors {
    name?: string;
    category?: string;
    quantity?: string;
    costPrice?: string;
    notes?: string;
}

export function validateWarehouseItem(input: WarehouseItemInput): WarehouseItemErrors {
    const errors: WarehouseItemErrors = {};
    if (!input.name.trim()) errors.name = 'اسم المنتج مطلوب';
    else if (input.name.length > WAREHOUSE_TEXT_LIMITS.name) errors.name = `اسم المنتج لا يمكن أن يتجاوز ${WAREHOUSE_TEXT_LIMITS.name} حرف`;
    if (!input.category.trim()) errors.category = 'التصنيف مطلوب — اختر تصنيفاً أو أضف تصنيفاً جديداً';
    else if (input.category.length > WAREHOUSE_TEXT_LIMITS.category) errors.category = `التصنيف لا يمكن أن يتجاوز ${WAREHOUSE_TEXT_LIMITS.category} حرف`;
    if (typeof input.notes === 'string' && input.notes.length > WAREHOUSE_TEXT_LIMITS.notes) {
        errors.notes = `الملاحظات لا يمكن أن تتجاوز ${WAREHOUSE_TEXT_LIMITS.notes} حرف`;
    }
    if (!Number.isFinite(input.quantity) || input.quantity < 1 || !Number.isInteger(input.quantity)) {
        errors.quantity = 'الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر';
    } else if (input.quantity > MAX_ITEM_QUANTITY) {
        errors.quantity = `الحد الأقصى للكمية ${QUANTITY_LIMIT_LABEL}`;
    }
    if (!Number.isFinite(input.costPrice) || input.costPrice < 0) {
        errors.costPrice = 'سعر التكلفة لا يمكن أن يكون سالباً';
    } else if (input.costPrice > MAX_MONEY_AMOUNT) {
        errors.costPrice = `الحد الأقصى لسعر التكلفة ${MONEY_LIMIT_LABEL} ج.م`;
    } else if (
        errors.quantity === undefined
        && input.quantity * input.costPrice > MAX_MONEY_AMOUNT
    ) {
        errors.costPrice = `قيمة العنصر (الكمية × سعر التكلفة) تتجاوز ${MONEY_LIMIT_LABEL} ج.م`;
    }
    return errors;
}

export function firstWarehouseError(errors: WarehouseItemErrors): string | null {
    return errors.name ?? errors.category ?? errors.quantity ?? errors.costPrice ?? errors.notes ?? null;
}

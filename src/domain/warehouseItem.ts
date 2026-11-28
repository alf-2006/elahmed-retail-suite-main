/**
 * Validation shared by the warehouse form and its tests.
 * The form only required a name, so items could be saved with no category
 * (breaking the category filter/totals), zero/negative quantities or a
 * negative cost price.
 */
export interface WarehouseItemInput {
    name: string;
    category: string;
    quantity: number;
    costPrice: number;
}

export interface WarehouseItemErrors {
    name?: string;
    category?: string;
    quantity?: string;
    costPrice?: string;
}

export function validateWarehouseItem(input: WarehouseItemInput): WarehouseItemErrors {
    const errors: WarehouseItemErrors = {};
    if (!input.name.trim()) errors.name = 'اسم المنتج مطلوب';
    if (!input.category.trim()) errors.category = 'التصنيف مطلوب — اختر تصنيفاً أو أضف تصنيفاً جديداً';
    if (!Number.isFinite(input.quantity) || input.quantity < 1 || !Number.isInteger(input.quantity)) {
        errors.quantity = 'الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر';
    }
    if (!Number.isFinite(input.costPrice) || input.costPrice < 0) {
        errors.costPrice = 'سعر التكلفة لا يمكن أن يكون سالباً';
    }
    return errors;
}

export function firstWarehouseError(errors: WarehouseItemErrors): string | null {
    return errors.name ?? errors.category ?? errors.quantity ?? errors.costPrice ?? null;
}

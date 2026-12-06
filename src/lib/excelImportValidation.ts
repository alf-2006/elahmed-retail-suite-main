import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';

import { isValidCarYear, maxCarYear } from '@/domain/cars/carImport';

export interface MappedRowValidation {
    /** For each mapped row (same order) true when it can be imported. */
    flags: boolean[];
    errors: string[];
    validRows: Record<string, unknown>[];
}

/**
 * Validate mapped rows against required fields and per-field rules.
 * `rowNumbers` lets the caller report the real spreadsheet row (header = row 1)
 * instead of the 1-based index inside the data rows.
 */
export function validateMappedRows(
    rows: Record<string, unknown>[],
    fieldDefinitions: FieldDefinition[],
    rowNumbers?: number[],
): MappedRowValidation {
    const requiredFields = fieldDefinitions.filter(f => f.required);
    const flags: boolean[] = [];
    const errors: string[] = [];
    const validRows: Record<string, unknown>[] = [];

    rows.forEach((row, index) => {
        const rowLabel = `صف ${rowNumbers?.[index] ?? index + 1}`;
        const missingFields = requiredFields.filter(f => {
            const value = row[f.key];
            return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
        });
        if (missingFields.length > 0) {
            flags.push(false);
            errors.push(`${rowLabel}: مفقود حقول مطلوبة - ${missingFields.map(f => f.label).join(', ')}`);
            return;
        }
        const invalidFields = fieldDefinitions.filter(f => {
            if (!f.validate || row[f.key] === undefined || row[f.key] === null || row[f.key] === '') return false;
            return f.validate(row[f.key], row) !== null;
        });
        if (invalidFields.length > 0) {
            flags.push(false);
            errors.push(`${rowLabel}: ${invalidFields.map(f => `${f.label} - ${f.validate?.(row[f.key], row)}`).join(', ')}`);
            return;
        }
        flags.push(true);
        validRows.push(row);
    });

    return { flags, errors, validRows };
}

const qtyText = MAX_ITEM_QUANTITY.toLocaleString('en-US');
const moneyText = MAX_MONEY_AMOUNT.toLocaleString('en-US');

/** Imported stock quantities must be whole numbers within the allowed range. */
export const validateQuantity = (value: unknown): string | null => {
    const n = Number(value);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > MAX_ITEM_QUANTITY) {
        return `يجب أن تكون عددًا صحيحًا بين 0 و ${qtyText}`;
    }
    return null;
};

/** Imported prices must be within the allowed money range. */
export const validateMoney = (value: unknown): string | null => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > MAX_MONEY_AMOUNT) {
        return `يجب أن تكون بين 0 و ${moneyText}`;
    }
    return null;
};

// Field types that can be mapped
type FieldType = 'text' | 'number' | 'date';

// Definition of fields available for mapping
export interface FieldDefinition {
    key: string;
    label: string;
    type: FieldType;
    required?: boolean;
    /** Additional spreadsheet headers that should map to this field. */
    aliases?: string[];
    /** Optional per-cell validation; return an error message to mark the row invalid. */
    validate?: (value: unknown, row: Record<string, unknown>) => string | null;
}

// Inventory type definitions with their fields
const INVENTORY_FIELD_DEFINITIONS: Record<string, FieldDefinition[]> = {
    mobile: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'barcode', label: 'الباركود', type: 'text' },
        { key: 'deviceType', label: 'نوع الجهاز', type: 'text' },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'condition', label: 'الحالة', type: 'text' },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
        { key: 'storage', label: 'التخزين', type: 'text' },
        { key: 'ram', label: 'الرام', type: 'text' },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'supplier', label: 'المورد', type: 'text' },
        { key: 'oldCostPrice', label: 'سعر التكلفة القديم', type: 'number', validate: validateMoney },
        {
            key: 'newCostPrice',
            label: 'سعر التكلفة الجديد',
            type: 'number',
            required: true,
            aliases: ['سعر التكلفة', 'سعر التكلفه', 'التكلفة', 'التكلفه', 'سعر الشراء', 'cost', 'cost price', 'costprice', 'purchase price', 'purchaseprice'],
            validate: validateMoney,
        },
        {
            key: 'salePrice',
            label: 'سعر البيع',
            type: 'number',
            required: true,
            aliases: ['البيع', 'sale', 'sale price', 'saleprice', 'selling', 'selling price', 'sellingprice', 'price'],
            validate: validateMoney,
        },
        { key: 'serialNumber', label: 'الرقم التسلسلي', type: 'text' },
        { key: 'notes', label: 'ملاحظات', type: 'text' },
        { key: 'description', label: 'الوصف', type: 'text' },
    ],
    computer: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'barcode', label: 'الباركود', type: 'text' },
        { key: 'deviceType', label: 'نوع الجهاز', type: 'text' },
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'condition', label: 'الحالة', type: 'text' },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
        { key: 'processor', label: 'المعالج', type: 'text' },
        { key: 'oldCostPrice', label: 'سعر التكلفة القديم', type: 'number', validate: validateMoney },
        { key: 'newCostPrice', label: 'سعر التكلفة الجديد', type: 'number', validate: validateMoney },
        { key: 'salePrice', label: 'سعر البيع', type: 'number', validate: validateMoney },
        { key: 'notes', label: 'ملاحظات', type: 'text' },
        { key: 'description', label: 'الوصف', type: 'text' },
    ],
    device: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'barcode', label: 'الباركود', type: 'text' },
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'condition', label: 'الحالة', type: 'text' },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
        { key: 'oldCostPrice', label: 'سعر التكلفة القديم', type: 'number', validate: validateMoney },
        { key: 'newCostPrice', label: 'سعر التكلفة الجديد', type: 'number', validate: validateMoney },
        { key: 'salePrice', label: 'سعر البيع', type: 'number', validate: validateMoney },
        { key: 'notes', label: 'ملاحظات', type: 'text' },
        { key: 'description', label: 'الوصف', type: 'text' },
    ],
    used_device: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'deviceType', label: 'نوع الجهاز', type: 'text' },
        { key: 'serialNumber', label: 'الرقم التسلسلي', type: 'text' },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'storage', label: 'التخزين', type: 'text' },
        { key: 'ram', label: 'الرام', type: 'text' },
        { key: 'condition', label: 'الحالة', type: 'text' },
        { key: 'purchasePrice', label: 'سعر الشراء', type: 'number', validate: validateMoney },
        { key: 'salePrice', label: 'سعر البيع', type: 'number', validate: validateMoney },
        { key: 'description', label: 'الوصف', type: 'text' },
    ],
    car: [
        { key: 'name', label: 'اسم السيارة', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        {
            key: 'year', label: 'سنة الصنع', type: 'number',
            validate: (value) => (isValidCarYear(value) ? null : `يجب أن تكون بين 1950 و ${maxCarYear()}`),
        },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'plateNumber', label: 'رقم اللوحة', type: 'text' },
        { key: 'licenseExpiry', label: 'تاريخ انتهاء الرخصة', type: 'date' },
        { key: 'condition', label: 'الحالة', type: 'text' },
        { key: 'purchasePrice', label: 'سعر الشراء', type: 'number', validate: validateMoney },
        { key: 'salePrice', label: 'سعر البيع', type: 'number', validate: validateMoney },
        { key: 'notes', label: 'ملاحظات', type: 'text' },
    ],
    warehouse: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
        { key: 'costPrice', label: 'سعر التكلفة', type: 'number', validate: validateMoney },
        { key: 'notes', label: 'ملاحظات', type: 'text' },
    ],
    accessory: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'barcode', label: 'الباركود', type: 'text' },
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'subcategory', label: 'الفئة الفرعية', type: 'text' },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'oldCostPrice', label: 'سعر التكلفة القديم', type: 'number', validate: validateMoney },
        { key: 'newCostPrice', label: 'سعر التكلفة الجديد', type: 'number', validate: validateMoney },
        { key: 'salePrice', label: 'سعر البيع', type: 'number', validate: validateMoney },
        { key: 'notes', label: 'ملاحظات', type: 'text' },
        { key: 'description', label: 'الوصف', type: 'text' },
    ],
    damaged: [
        { key: 'date', label: 'التاريخ', type: 'date' },
        { key: 'productName', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
        { key: 'costPrice', label: 'سعر التكلفة', type: 'number', validate: validateMoney },
        { key: 'totalLoss', label: 'إجمالي الخسارة', type: 'number', validate: validateMoney },
        { key: 'reason', label: 'السبب', type: 'text' },
        { key: 'category', label: 'الفئة', type: 'text' },
    ],
    product: [
        { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'barcode', label: 'الباركود', type: 'text' },
        { key: 'category', label: 'الفئة', type: 'text' },
        { key: 'supplier', label: 'المورد', type: 'text' },
        { key: 'costPrice', label: 'سعر التكلفة', type: 'number', validate: validateMoney },
        { key: 'sellingPrice', label: 'سعر البيع', type: 'number', validate: validateMoney },
        { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
    ],
};

const normalizeHeader = (value: string): string => value
    .trim()
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ');

/** Return the field definitions used by the mapping dialog for an inventory type. */
export function getInventoryFieldDefinitions(inventoryType: string): FieldDefinition[] {
    return INVENTORY_FIELD_DEFINITIONS[inventoryType] || INVENTORY_FIELD_DEFINITIONS.product;
}

/**
 * Map spreadsheet headers to fields, preferring explicit aliases and exact labels
 * over the fuzzy fallback used for legacy templates.
 */
export function mapExcelHeadersToFields(
    headers: string[],
    fieldDefinitions: FieldDefinition[],
): Record<string, string> {
    const mapping: Record<string, string> = {};

    headers.forEach((header) => {
        const normalizedHeader = normalizeHeader(header);
        if (!normalizedHeader) return;

        let bestMatchKey: string | undefined;
        let bestMatchScore = -1;
        fieldDefinitions.forEach((field) => {
            const candidates = [field.key, field.label, ...(field.aliases || [])]
                .map(normalizeHeader)
                .filter(Boolean);

            candidates.forEach((candidate) => {
                const exact = normalizedHeader === candidate;
                const fuzzy = normalizedHeader.includes(candidate) || candidate.includes(normalizedHeader);
                if (!exact && (normalizedHeader.length < 3 || !fuzzy)) return;

                const score = exact ? 10000 + candidate.length : candidate.length;
                if (score > bestMatchScore) {
                    bestMatchKey = field.key;
                    bestMatchScore = score;
                }
            });
        });

        if (bestMatchKey) mapping[header] = bestMatchKey;
    });

    return mapping;
}

/** Return required fields that have no mapped spreadsheet column yet. */
export function getUnmappedRequiredFields(
    fieldDefinitions: FieldDefinition[],
    columnMapping: Record<string, string>,
): FieldDefinition[] {
    const mappedFieldKeys = new Set(Object.values(columnMapping).filter((value) => value && value !== 'ignore'));
    return fieldDefinitions.filter((field) => field.required && !mappedFieldKeys.has(field.key));
}

import { describe, expect, it } from 'vitest';
import {
  getInventoryFieldDefinitions,
  getUnmappedRequiredFields,
  mapExcelHeadersToFields,
  validateMappedRows,
  validateMoney,
  validateQuantity,
} from '@/components/ExcelColumnMappingDialog';
import type { FieldDefinition } from '@/components/ExcelColumnMappingDialog';
import { MAX_ITEM_QUANTITY, MAX_MONEY_AMOUNT } from '@/domain/money';
import { INVENTORY_SPREADSHEET_LABELS } from '@/lib/inventorySpreadsheetLabels';

describe('inventory spreadsheet Arabic labels', () => {
  it('uses import terminology for inventory spreadsheet actions', () => {
    expect(INVENTORY_SPREADSHEET_LABELS.importExcel).toBe('استيراد Excel');
    expect(INVENTORY_SPREADSHEET_LABELS.importDataFromExcel).toBe('استيراد بيانات من Excel');
    expect(INVENTORY_SPREADSHEET_LABELS.importing).toContain('الاستيراد');
    expect(INVENTORY_SPREADSHEET_LABELS.importRecords(280)).toBe('استيراد 280 سجل');
    expect(INVENTORY_SPREADSHEET_LABELS.importSuccess).toBe('تم الاستيراد بنجاح');
    expect(Object.values(INVENTORY_SPREADSHEET_LABELS).filter(value => typeof value === 'string').join(' ')).not.toContain('استرداد');
  });
});

describe('Excel import amount validation', () => {
  it('accepts valid quantities', () => {
    expect(validateQuantity(0)).toBeNull();
    expect(validateQuantity('25')).toBeNull();
    expect(validateQuantity(MAX_ITEM_QUANTITY)).toBeNull();
  });

  it('rejects negative, fractional and oversized quantities', () => {
    expect(validateQuantity(-5)).not.toBeNull();
    expect(validateQuantity(2.5)).not.toBeNull();
    expect(validateQuantity(1_000_000_000_000)).not.toBeNull();
    expect(validateQuantity('abc')).not.toBeNull();
  });

  it('accepts valid money amounts', () => {
    expect(validateMoney(0)).toBeNull();
    expect(validateMoney('1500.50')).toBeNull();
    expect(validateMoney(MAX_MONEY_AMOUNT)).toBeNull();
  });

  it('rejects negative, non-numeric and oversized money amounts', () => {
    expect(validateMoney(-1)).not.toBeNull();
    expect(validateMoney(1_000_000_000_000_000)).not.toBeNull();
    expect(validateMoney(Number.NaN)).not.toBeNull();
    expect(validateMoney('xyz')).not.toBeNull();
  });
});

describe('validateMappedRows', () => {
  const fields: FieldDefinition[] = [
    { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
    { key: 'quantity', label: 'الكمية', type: 'number', validate: validateQuantity },
  ];

  it('marks missing required fields and reports the real spreadsheet row', () => {
    const result = validateMappedRows(
      [{ name: 'شاحن', quantity: 5 }, { name: '', quantity: 3 }],
      fields,
      [2, 3],
    );
    expect(result.flags).toEqual([true, false]);
    expect(result.validRows).toHaveLength(1);
    expect(result.errors[0]).toContain('صف 3');
    expect(result.errors[0]).toContain('اسم المنتج');
  });

  it('rejects rows failing per-field validation but keeps them flagged', () => {
    const result = validateMappedRows([{ name: 'كابل', quantity: -2 }], fields, [2]);
    expect(result.flags).toEqual([false]);
    expect(result.validRows).toHaveLength(0);
    expect(result.errors[0]).toContain('الكمية');
  });

  it('falls back to 1-based index when row numbers are not provided', () => {
    const result = validateMappedRows([{ name: '', quantity: 1 }], fields);
    expect(result.errors[0]).toContain('صف 1');
  });

  it('keeps a required numeric zero valid while rejecting a blank required value', () => {
    const requiredPriceFields: FieldDefinition[] = [
      { key: 'name', label: 'اسم المنتج', type: 'text', required: true },
      { key: 'newCostPrice', label: 'سعر التكلفة الجديد', type: 'number', required: true, validate: validateMoney },
    ];

    const zeroResult = validateMappedRows([{ name: 'هاتف تجريبي', newCostPrice: 0 }], requiredPriceFields);
    const blankResult = validateMappedRows([{ name: 'هاتف تجريبي', newCostPrice: '' }], requiredPriceFields);

    expect(zeroResult.flags).toEqual([true]);
    expect(zeroResult.validRows).toHaveLength(1);
    expect(blankResult.flags).toEqual([false]);
    expect(blankResult.errors[0]).toContain('سعر التكلفة الجديد');
  });
});

describe('mobile Excel header mapping', () => {
  const mobileFields = getInventoryFieldDefinitions('mobile');

  it('maps a realistic Arabic sheet, including ordinary cost-price aliases', () => {
    const mapping = mapExcelHeadersToFields(
      ['اسم المنتج', 'الموديل', 'سعر التكلفه', 'سعر البيع', 'الكمية'],
      mobileFields,
    );

    expect(mapping).toMatchObject({
      'اسم المنتج': 'name',
      'الموديل': 'model',
      'سعر التكلفه': 'newCostPrice',
      'سعر البيع': 'salePrice',
      'الكمية': 'quantity',
    });
  });

  it('surfaces unmapped mandatory mobile price and cost fields', () => {
    const missing = getUnmappedRequiredFields(mobileFields, { 'اسم المنتج': 'name' });

    expect(missing.map((field) => field.key)).toEqual(['newCostPrice', 'salePrice']);
  });

  it('accepts mandatory mobile prices when both are explicitly zero', () => {
    const result = validateMappedRows(
      [{ name: 'هاتف مجاني', newCostPrice: 0, salePrice: 0 }],
      mobileFields,
      [2],
    );

    expect(result.flags).toEqual([true]);
    expect(result.validRows).toHaveLength(1);
  });
});

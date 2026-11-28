import { describe, expect, it } from 'vitest';
import { firstDuplicateBarcode, resolveUnitBarcodes } from '@/domain/mobileBarcode';

describe('resolveUnitBarcodes', () => {
  let n = 0;
  const gen = () => `MOB-GEN${++n}`;

  it('uses the unit barcode when written', () => {
    expect(resolveUnitBarcodes([{ barcode: '111' }], '999', gen)).toEqual(['111']);
  });

  it('uses the product-level barcode for a single unit (was ignored before)', () => {
    expect(resolveUnitBarcodes([{ barcode: '  ' }], '359999000011111', gen)).toEqual(['359999000011111']);
  });

  it('ignores the product-level barcode when there are several units', () => {
    const out = resolveUnitBarcodes([{ barcode: '' }, { barcode: '' }], '999', gen);
    expect(out).toHaveLength(2);
    expect(out.every((b) => b.startsWith('MOB-GEN'))).toBe(true);
    expect(new Set(out).size).toBe(2);
  });

  it('keeps a mix of written and generated barcodes', () => {
    const out = resolveUnitBarcodes([{ barcode: '111' }, { barcode: '' }], '999', gen);
    expect(out[0]).toBe('111');
    expect(out[1]).toMatch(/^MOB-GEN/);
  });
});

describe('firstDuplicateBarcode', () => {
  it('returns the repeated barcode', () => {
    expect(firstDuplicateBarcode(['111', '222', '111'])).toBe('111');
  });

  it('returns null when all are unique or empty', () => {
    expect(firstDuplicateBarcode(['111', '222', ''])).toBeNull();
  });
});

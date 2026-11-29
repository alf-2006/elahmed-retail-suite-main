import { describe, expect, it } from 'vitest';
import {
  buildItemBarcode,
  cleanBarcode,
  isLegacyIdBarcode,
  resolveStoredBarcode,
} from '@/domain/barcodeNormalize';

const UUID = 'ac7e35b8-05e0-4b2d-8788-a9e3d0341155';

describe('barcodeNormalize', () => {
  it('detects UUID barcodes and barcodes equal to the row id', () => {
    expect(isLegacyIdBarcode(UUID, UUID)).toBe(true);
    expect(isLegacyIdBarcode('', 'abc')).toBe(true);
    expect(isLegacyIdBarcode(null, 'abc')).toBe(true);
    expect(isLegacyIdBarcode('MOB-TEST0001', 'abc')).toBe(false);
    expect(isLegacyIdBarcode('ac7e35b805e04b2d8788a9e3d0341155', UUID)).toBe(true);
  });

  it('treats the product name stored as barcode as unusable', () => {
    expect(isLegacyIdBarcode('شاشة تجربة', 'dc52909f', 'شاشة تجربة')).toBe(true);
    expect(resolveStoredBarcode({ id: 'dc52909f', name: 'شاشة تجربة', barcode: 'شاشة تجربة' }, 'MSP', new Set())).toMatch(/^MSP-/);
  });

  it('collapses repeated dashes', () => {
    expect(cleanBarcode('MOB--MX0PDLZB1D5E')).toBe('MOB-MX0PDLZB1D5E');
    expect(cleanBarcode('  -AUTO-123- ')).toBe('AUTO-123');
  });

  it('builds deterministic, readable codes', () => {
    const first = buildItemBarcode('MOB', 'id-1');
    expect(first).toBe(buildItemBarcode('MOB', 'id-1'));
    expect(first).toMatch(/^MOB-[0-9A-Z]{7}$/);
    expect(buildItemBarcode('MOB-', 'id-1')).toBe(first);
    expect(buildItemBarcode('MOB', 'id-1', 1)).not.toBe(first);
  });

  it('replaces UUID barcodes with a new unique code', () => {
    const taken = new Set<string>();
    const next = resolveStoredBarcode({ id: UUID, barcode: UUID }, 'MOB', taken);
    expect(next).toMatch(/^MOB-/);
    expect(taken.has(next!.toUpperCase())).toBe(true);
  });

  it('keeps healthy barcodes but still reserves them', () => {
    const taken = new Set<string>();
    expect(resolveStoredBarcode({ id: 'x', barcode: 'MOB-GOOD1' }, 'MOB', taken)).toBeNull();
    expect(taken.has('MOB-GOOD1')).toBe(true);
  });

  it('repairs double dashes without inventing a new code', () => {
    const taken = new Set<string>();
    expect(resolveStoredBarcode({ id: 'x', barcode: 'MOB--DUP' }, 'MOB', taken)).toBe('MOB-DUP');
  });

  it('regenerates duplicates so each item keeps a unique code', () => {
    const taken = new Set<string>();
    const first = resolveStoredBarcode({ id: 'a', barcode: 'MOB-SAME' }, 'MOB', taken);
    const second = resolveStoredBarcode({ id: 'b', barcode: 'MOB-SAME' }, 'MOB', taken);
    expect(first).toBeNull();
    expect(second).toMatch(/^MOB-/);
    expect(second).not.toBe('MOB-SAME');
  });
});

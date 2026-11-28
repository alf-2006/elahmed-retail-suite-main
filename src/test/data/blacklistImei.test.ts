import { describe, it, expect } from 'vitest';
import { normalizeImei, isValidImei, addToBlacklist, getBlacklist, saveBlacklist, findBlacklistedProduct } from '@/data/blacklistData';

describe('blacklist IMEI validation', () => {
  it('normalizes spaces, dashes and Arabic digits', () => {
    expect(normalizeImei('356 938-08 123456 7')).toBe('356938081234567');
    expect(normalizeImei('٣٥٦٩٣٨٠٨١٢٣٤٥٦٧')).toBe('356938081234567');
  });

  it('accepts 14 or 15 digit IMEIs only', () => {
    expect(isValidImei('356938081234567')).toBe(true);
    expect(isValidImei('356 938 081 234 56')).toBe(true);
    expect(isValidImei('1234567890123')).toBe(false);
    expect(isValidImei('ABC اسم عربي')).toBe(false);
    expect(isValidImei('')).toBe(false);
  });
});

describe('findBlacklistedProduct', () => {
  it('blocks a product whose barcode matches an active blacklist entry', () => {
    addToBlacklist({
      imei: '356 938 081 234 567',
      deviceName: 'iPhone 13 Pro',
      reason: 'stolen',
      reportedDate: '2026-11-28',
      status: 'active',
      createdBy: 'admin',
    });
    const hit = findBlacklistedProduct({ id: 'prod-x', barcode: '356938081234567', source: 'legacy' });
    expect(hit?.deviceName).toBe('iPhone 13 Pro');
  });

  it('ignores resolved entries and unrelated devices', () => {
    const list = getBlacklist().map((entry) => ({ ...entry, status: 'resolved' as const }));
    saveBlacklist(list);
    expect(findBlacklistedProduct({ id: 'prod-x', barcode: '356938081234567', source: 'legacy' })).toBeNull();
    expect(findBlacklistedProduct({ id: 'prod-y', barcode: '111222333444555', source: 'legacy' })).toBeNull();
  });
});

import { describe, it, expect } from 'vitest';
import { normalizeImei, isValidImei } from '@/data/blacklistData';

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

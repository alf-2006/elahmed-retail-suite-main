import { describe, expect, it } from 'vitest';
import { customerProfileError, normalizePhoneDigits, validateCustomerPhone } from '@/domain/customerContact';

describe('validateCustomerPhone', () => {
  it('accepts an empty phone because the field is optional', () => {
    expect(validateCustomerPhone('')).toBeNull();
    expect(validateCustomerPhone('   ')).toBeNull();
  });

  it('accepts Egyptian numbers written with spaces, dashes or a country code', () => {
    expect(validateCustomerPhone('0101 234 5678')).toBeNull();
    expect(validateCustomerPhone('010-1234-5678')).toBeNull();
    expect(validateCustomerPhone('+201012345678')).toBeNull();
  });

  it('accepts Arabic-Indic digits', () => {
    expect(validateCustomerPhone('٠١٠١٢٣٤٥٦٧٨')).toBeNull();
  });

  it('rejects text and too short numbers (this used to be saved as-is)', () => {
    expect(validateCustomerPhone('abc')).not.toBeNull();
    expect(validateCustomerPhone('12345')).not.toBeNull();
    expect(validateCustomerPhone('01012abc678')).not.toBeNull();
  });
});

describe('normalizePhoneDigits', () => {
  it('converts Arabic-Indic digits and strips separators for duplicate checks', () => {
    expect(normalizePhoneDigits('٠١٠ ١٢٣٤ ٥٦٧٨')).toBe('01012345678');
    expect(normalizePhoneDigits('010-1234-5678')).toBe('01012345678');
  });
});

describe('customerProfileError', () => {
  it('accepts a normal customer', () => {
    expect(customerProfileError({ name: 'أحمد علي', phone: '01012345678', email: 'a@b.com', address: 'القاهرة', notes: 'VIP' })).toBeNull();
    expect(customerProfileError({ name: 'مورد', phone: '', email: '', address: '', notes: '' })).toBeNull();
  });
  it('rejects a 3000-char name that used to be saved', () => {
    expect(customerProfileError({ name: 'ع'.repeat(3000) })).toContain('أطول من اللازم');
  });
  it('rejects invalid email and phone', () => {
    expect(customerProfileError({ name: 'x', email: 'not-an-email' })).toContain('البريد');
    expect(customerProfileError({ name: 'x', phone: 'abc' })).toContain('الهاتف');
  });
  it('caps address and notes', () => {
    expect(customerProfileError({ name: 'x', address: 'a'.repeat(201) })).toContain('العنوان');
    expect(customerProfileError({ name: 'x', notes: 'a'.repeat(501) })).toContain('الملاحظات');
  });
});

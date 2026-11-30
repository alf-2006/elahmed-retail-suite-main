import { describe, expect, it } from 'vitest';
import {
  CUSTOMER_PROFILE_LIMITS,
  customerEmailError,
  customerProfileTextError,
  normalizeCustomerProfileText,
} from '@/domain/customerProfileText';

describe('customerProfileText', () => {
  it('accepts normal customer data', () => {
    expect(customerProfileTextError({ name: 'محمد حسن', address: 'القاهرة', notes: 'عميل دائم' })).toBeNull();
  });

  it('rejects a very long customer name', () => {
    const error = customerProfileTextError({ name: 'C'.repeat(CUSTOMER_PROFILE_LIMITS.name.max + 1) });
    expect(error).toContain('اسم العميل');
    expect(error).toContain(String(CUSTOMER_PROFILE_LIMITS.name.max));
  });

  it('rejects long address, email and notes', () => {
    expect(customerProfileTextError({ address: 'A'.repeat(201) })).toContain('عنوان العميل');
    expect(customerProfileTextError({ email: 'e'.repeat(121) })).toContain('البريد الإلكتروني');
    expect(customerProfileTextError({ notes: 'N'.repeat(501) })).toContain('ملاحظات العميل');
  });

  it('validates optional customer email format', () => {
    expect(customerEmailError('')).toBeNull();
    expect(customerEmailError('  ')).toBeNull();
    expect(customerEmailError('user@example.com')).toBeNull();
    expect(customerEmailError('not-an-email')).toBe('البريد الإلكتروني غير صالح');
    expect(customerEmailError('user@domain')).toBe('البريد الإلكتروني غير صالح');
  });
  it('truncates legacy oversized values', () => {
    const result = normalizeCustomerProfileText({ name: 'C'.repeat(3000), notes: 'N'.repeat(5000) });
    expect(result.name).toHaveLength(CUSTOMER_PROFILE_LIMITS.name.max);
    expect(result.notes).toHaveLength(CUSTOMER_PROFILE_LIMITS.notes.max);
  });
});

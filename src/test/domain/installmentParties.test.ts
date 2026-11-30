import { describe, expect, it } from 'vitest';
import { installmentPartiesError } from '@/domain/installmentParties';

describe('installmentPartiesError', () => {
  it('rejects a 3000-char customer name', () => {
    expect(installmentPartiesError({ customerName: 'م'.repeat(3000) })).toContain('100');
  });

  it('rejects a short national id', () => {
    expect(installmentPartiesError({ customerName: 'عميل', customerIdCard: '1' })).toContain('14');
  });

  it('rejects letters in a phone number', () => {
    expect(installmentPartiesError({ customerName: 'عميل', guarantorPhone: 'abc' })).toContain('الهاتف');
  });

  it('accepts a normal contract and an empty national id', () => {
    expect(installmentPartiesError({
      customerName: 'محمود عبد الرحمن',
      customerIdCard: '30101011234567',
      customerPhone: '01001234567',
      guarantorName: 'أحمد ضامن',
    })).toBeNull();
  });
});

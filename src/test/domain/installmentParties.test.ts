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

  it('rejects a very long custom field label or value', () => {
    expect(installmentPartiesError({
      customerName: 'عميل',
      customFields: [{ label: 'L'.repeat(61), value: 'x' }],
    })).toContain('اسم الحقل الإضافي رقم 1');
    expect(installmentPartiesError({
      customerName: 'عميل',
      customFields: [{ label: 'IMEI', value: 'V'.repeat(301) }],
    })).toContain('قيمة الحقل الإضافي رقم 1');
  });
  it('accepts normal custom fields', () => {
    expect(installmentPartiesError({
      customerName: 'عميل',
      customFields: [{ label: 'IMEI', value: '356789012345678' }],
    })).toBeNull();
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

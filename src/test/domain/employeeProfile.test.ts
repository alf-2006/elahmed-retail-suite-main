import { describe, expect, it } from 'vitest';
import { employeeProfileError, EMPLOYEE_TEXT_LIMITS } from '@/domain/employeeProfile';

describe('employeeProfileError', () => {
  it('rejects an empty name', () => {
    expect(employeeProfileError({ name: '  ' })).toBe('الاسم مطلوب');
  });

  it('rejects a 3000-char name', () => {
    expect(employeeProfileError({ name: 'م'.repeat(3000) })).toContain('80');
  });

  it('rejects a phone with letters', () => {
    expect(employeeProfileError({ name: 'سارة', phone: 'abc' })).toContain('الهاتف');
  });

  it('accepts a normal employee and an empty phone', () => {
    expect(employeeProfileError({ name: 'سارة محاسبة', phone: '' })).toBeNull();
    expect(employeeProfileError({ name: 'سارة محاسبة', phone: '01001234567' })).toBeNull();
  });

  it('rejects long notes', () => {
    expect(employeeProfileError({ name: 'سارة', notes: 'ن'.repeat(EMPLOYEE_TEXT_LIMITS.notes + 1) })).toContain('500');
  });
});

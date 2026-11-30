import { describe, expect, it } from 'vitest';
import { partnerProfileError, PARTNER_TEXT_LIMITS } from '@/domain/partnerProfile';

describe('partnerProfileError', () => {
  it('rejects an empty name', () => {
    expect(partnerProfileError({ name: '   ' })).toBe('اسم الشريك مطلوب');
  });

  it('rejects a 3000-char name', () => {
    expect(partnerProfileError({ name: 'ش'.repeat(3000) })).toContain('60');
  });

  it('rejects a phone with letters', () => {
    expect(partnerProfileError({ name: 'شريك', phone: 'abcdefghij' })).toContain('الهاتف');
  });

  it('accepts a normal partner and optional empty phone', () => {
    expect(partnerProfileError({ name: 'شريك تجربة', phone: '' })).toBeNull();
    expect(partnerProfileError({ name: 'شريك تجربة', phone: '01001234567' })).toBeNull();
  });

  it('rejects long notes', () => {
    expect(partnerProfileError({ name: 'شريك', notes: 'ن'.repeat(PARTNER_TEXT_LIMITS.notes + 1) })).toContain('500');
  });
});

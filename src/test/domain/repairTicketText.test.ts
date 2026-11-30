import { describe, expect, it } from 'vitest';
import { repairTicketTextError } from '@/domain/repairTicketText';

describe('repairTicketTextError', () => {
  it('rejects a 3000-char customer name', () => {
    expect(repairTicketTextError({ customerName: 'ع'.repeat(3000) })).toContain('100');
  });

  it('rejects a 5000-char issue description', () => {
    expect(repairTicketTextError({ issueDescription: 'ش'.repeat(5000) })).toContain('2000');
  });

  it('rejects a phone with letters', () => {
    expect(repairTicketTextError({ customer_phone: 'abc' })).toContain('الهاتف');
  });

  it('ignores fields that are not part of a partial update', () => {
    expect(repairTicketTextError({ internalNotes: 'ملاحظة' })).toBeNull();
  });

  it('rejects an empty customer name when provided', () => {
    expect(repairTicketTextError({ customerName: '  ' })).toBe('اسم العميل مطلوب');
  });
});

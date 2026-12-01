import { describe, expect, it } from 'vitest';
import {
  normalizePartnerPhone,
  partnerBalanceAdjustmentError,
  partnerDeletionError,
  partnerDuplicateError,
} from '@/domain/partnerGuards';

const partner = (over: Partial<{ id: string; name: string; phone: string; balance: number }> = {}) => ({
  id: over.id ?? 'p1',
  name: over.name ?? 'أحمد',
  phone: over.phone ?? '01012345678',
  balance: over.balance ?? 0,
});

describe('partnerDeletionError', () => {
  it('allows deleting a partner with a zero balance', () => {
    expect(partnerDeletionError(partner())).toBeNull();
    expect(partnerDeletionError(partner({ balance: 0.004 }))).toBeNull();
  });

  it('blocks deleting a partner who owes money or is owed money', () => {
    expect(partnerDeletionError(partner({ balance: 500 }))).toContain('لا يمكن حذف');
    expect(partnerDeletionError(partner({ balance: -250 }))).toContain('عليه');
  });
});

describe('normalizePartnerPhone', () => {
  it('normalizes arabic digits and country prefixes', () => {
    expect(normalizePartnerPhone('٠١٠١٢٣٤٥٦٧٨')).toBe('01012345678');
    expect(normalizePartnerPhone('+20 101 234 5678')).toBe('01012345678');
    expect(normalizePartnerPhone('00201012345678')).toBe('01012345678');
  });
});

describe('partnerDuplicateError', () => {
  const list = [partner({ id: 'a', name: 'محمد', phone: '01011111111' })];

  it('rejects the same name and phone', () => {
    expect(partnerDuplicateError(list, { name: ' محمد ', phone: '٠١٠١١١١١١١١' })).toContain('يوجد شريك');
  });

  it('rejects the same name without phone', () => {
    expect(partnerDuplicateError(list, { name: 'محمد', phone: '' })).toBeNull(); // phone differs
    expect(partnerDuplicateError([partner({ name: 'محمد', phone: '' })], { name: 'محمد', phone: '' })).toContain('يوجد شريك');
  });

  it('ignores the edited partner itself', () => {
    expect(partnerDuplicateError(list, { name: 'محمد', phone: '01011111111' }, 'a')).toBeNull();
  });

  it('allows a different name', () => {
    expect(partnerDuplicateError(list, { name: 'علي', phone: '01011111111' })).toBeNull();
  });
});

describe('partnerBalanceAdjustmentError', () => {
  it('requires a real change and a reason', () => {
    expect(partnerBalanceAdjustmentError(100, 100, 'تصحيح')).toContain('مطابق');
    expect(partnerBalanceAdjustmentError(100, 200, '')).toContain('سبب');
    expect(partnerBalanceAdjustmentError(100, 200, 'x')).toContain('قصير');
    expect(partnerBalanceAdjustmentError(100, Number.NaN, 'تصحيح')).toContain('غير صحيح');
    expect(partnerBalanceAdjustmentError(100, 200, 'تصحيح رصيد')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { BLACKLIST_TEXT_LIMITS, blacklistEntryTextError, normalizeBlacklistText } from '@/domain/blacklistEntry';

describe('blacklistEntryTextError', () => {
  it('يقبل بيانات عادية', () => {
    expect(blacklistEntryTextError({ deviceName: 'iPhone 13', ownerName: 'كريم', ownerPhone: '01055556666' })).toBeNull();
  });

  it('يرفض اسم جهاز واسم مالك بطول 3000 حرف', () => {
    expect(blacklistEntryTextError({ deviceName: 'X'.repeat(3000) })).toContain('اسم الجهاز');
    expect(blacklistEntryTextError({ deviceName: 'iPhone', ownerName: 'X'.repeat(3000) })).toContain('اسم المالك');
  });

  it('يرفض هاتف مالك غير رقمي', () => {
    expect(blacklistEntryTextError({ deviceName: 'iPhone', ownerPhone: 'abc' })).not.toBeNull();
  });

  it('يرفض ملاحظات 5000 حرف ويقبل الحد الأقصى', () => {
    expect(blacklistEntryTextError({ deviceName: 'iPhone', notes: 'X'.repeat(5000) })).toContain('ملاحظات');
    expect(blacklistEntryTextError({ deviceName: 'iPhone', notes: 'X'.repeat(BLACKLIST_TEXT_LIMITS.notes) })).toBeNull();
  });

  it('يقصر القيم القديمة عند القراءة', () => {
    const normalized = normalizeBlacklistText({ deviceName: 'X'.repeat(3000), notes: 'X'.repeat(5000) });
    expect(normalized.deviceName).toHaveLength(BLACKLIST_TEXT_LIMITS.deviceName);
    expect(normalized.notes).toHaveLength(BLACKLIST_TEXT_LIMITS.notes);
  });
});

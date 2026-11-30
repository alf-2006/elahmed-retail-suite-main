import { describe, expect, it } from 'vitest';
import { REMINDER_DESCRIPTION_MAX, REMINDER_TITLE_MAX, reminderTextError } from '@/data/remindersData';

describe('reminderTextError', () => {
  it('accepts normal titles and descriptions', () => {
    expect(reminderTextError('الاتصال بالعميل')).toBeNull();
    expect(reminderTextError('مراجعة مخزون ديسمبر', 'متابعة الجرد الشهري')).toBeNull();
    expect(reminderTextError('ط'.repeat(REMINDER_TITLE_MAX))).toBeNull();
  });

  it('rejects a title longer than the limit', () => {
    const error = reminderTextError('ط'.repeat(REMINDER_TITLE_MAX + 1));
    expect(error).toContain('عنوان التذكير أطول من المسموح');
    expect(error).toContain(String(REMINDER_TITLE_MAX));
  });

  it('rejects a description longer than the limit', () => {
    const error = reminderTextError('عنوان', 'ط'.repeat(REMINDER_DESCRIPTION_MAX + 1));
    expect(error).toContain('وصف التذكير أطول من المسموح');
  });
});

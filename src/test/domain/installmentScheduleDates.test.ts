import { describe, expect, it } from 'vitest';
import { generateInstallmentSchedule } from '@/domain/installments';

describe('تواريخ جدول الأقساط', () => {
  it('لا ترجع اليوم السابق في المناطق الزمنية الموجبة (مصر UTC+2/+3)', () => {
    const schedule = generateInstallmentSchedule(3000, 3, '2026-12-15');
    expect(schedule.map((row) => row.dueDate)).toEqual([
      '2026-12-15',
      '2027-01-15',
      '2027-02-15',
    ]);
  });

  it('لا تتخطى فبراير عندما يبدأ العقد يوم 31', () => {
    const schedule = generateInstallmentSchedule(3000, 3, '2026-01-31');
    expect(schedule.map((row) => row.dueDate)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ]);
  });

  it('ترجع جدولاً فارغاً لتاريخ غير صالح', () => {
    expect(generateInstallmentSchedule(3000, 3, '')).toEqual([]);
    expect(generateInstallmentSchedule(3000, 3, '2026-02-31')).toEqual([]);
  });
});

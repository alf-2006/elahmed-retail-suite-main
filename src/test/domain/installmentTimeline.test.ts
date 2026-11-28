import { describe, expect, it } from 'vitest';
import { buildContractScheduleTimeline, generateInstallmentSchedule } from '@/domain/installments';

describe('buildContractScheduleTimeline', () => {
  it('يخصم قيمة القسط كاملة حتى في الصفوف غير المسددة (الرصيد لا يتوقف)', () => {
    const schedule = generateInstallmentSchedule(30000, 12, '2026-12-28');
    const rows = buildContractScheduleTimeline({ schedule }, '2026-11-28');
    expect(rows.map((r) => r.actualRemainingAfter)).toEqual([
      27500, 25000, 22500, 20000, 17500, 15000, 12500, 10000, 7500, 5000, 2500, 0,
    ]);
  });

  it('يحسب الرصيد بعد الدفعة مع مراعاة المدفوع جزئيًا والحالة', () => {
    const schedule = generateInstallmentSchedule(1000, 4, '2026-12-01').map((item, i) => ({
      ...item,
      paidAmount: i === 0 ? 250 : i === 1 ? 100 : 0,
    }));
    const rows = buildContractScheduleTimeline({ schedule }, '2026-11-28');
    expect(rows[0].actualRemainingAfter).toBe(750);
    expect(rows[0].statusLabel).toBe('مدفوع');
    expect(rows[1].actualRemainingAfter).toBe(500);
    expect(rows[1].statusLabel).toBe('مفتوح');
    expect(rows[2].actualRemainingAfter).toBe(250);
  });

  it('يعتبر القسط متأخرًا لو تاريخه قبل اليوم وغير مسدد', () => {
    const schedule = generateInstallmentSchedule(600, 2, '2026-01-01');
    const rows = buildContractScheduleTimeline({ schedule }, '2026-11-28');
    expect(rows[0].statusLabel).toBe('متأخر');
  });
});

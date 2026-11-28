import { describe, expect, it } from 'vitest';
import { getRepairStatusBucket, isRepairOpen, normalizeRepairStatus } from '@/data/repairsData';

describe('normalizeRepairStatus', () => {
  it('يوحّد الحالات القديمة مع الحالات التفصيلية', () => {
    expect(normalizeRepairStatus('pending')).toBe('received');
    expect(normalizeRepairStatus('in_progress')).toBe('repairing');
    expect(normalizeRepairStatus('waiting_for_parts')).toBe('waiting_parts');
    expect(normalizeRepairStatus('completed')).toBe('ready');
    expect(normalizeRepairStatus('done')).toBe('ready');
  });

  it('يترك الحالات التفصيلية كما هي', () => {
    for (const status of ['received', 'diagnosing', 'repairing', 'waiting_parts', 'testing', 'ready', 'delivered', 'cancelled']) {
      expect(normalizeRepairStatus(status)).toBe(status);
    }
  });

  it('يعتبر الحالة الفارغة «استلام»', () => {
    expect(normalizeRepairStatus(undefined)).toBe('received');
    expect(normalizeRepairStatus(null)).toBe('received');
    expect(normalizeRepairStatus('')).toBe('received');
  });

  it('يبقي التطبيع متسقًا مع مجالات التذاكر (bucket)', () => {
    // التذاكر القديمة والجديدة لنفس المرحلة تظهر في نفس العداد
    expect(getRepairStatusBucket(normalizeRepairStatus('completed'))).toBe(getRepairStatusBucket('ready'));
    expect(getRepairStatusBucket(normalizeRepairStatus('in_progress'))).toBe(getRepairStatusBucket('repairing'));
    expect(isRepairOpen(normalizeRepairStatus('in_progress'))).toBe(true);
    expect(isRepairOpen(normalizeRepairStatus('completed'))).toBe(false);
  });
});

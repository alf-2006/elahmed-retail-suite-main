import { describe, expect, it } from 'vitest';
import { isRepairRevenueEntry } from '@/data/otherRevenueData';

describe('isRepairRevenueEntry', () => {
  it('flags entries auto-posted by the maintenance page', () => {
    expect(isRepairRevenueEntry({ id: 'repair-revenue-abc', category: 'إيراد صيانة' })).toBe(true);
    expect(isRepairRevenueEntry({ id: 'repair-revenue-abc', category: 'أخرى' })).toBe(true);
    expect(isRepairRevenueEntry({ id: 'x1', category: 'إيراد صيانة' })).toBe(true);
  });

  it('does not flag normal revenue entries', () => {
    expect(isRepairRevenueEntry({ id: 'uuid-1', category: 'عمولة موزع' })).toBe(false);
  });
});

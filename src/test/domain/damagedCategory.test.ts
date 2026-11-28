import { describe, it, expect } from 'vitest';
import { damagedCategoryForProduct, totalLossInMonth } from '@/domain/damaged/damagedCategory';

describe('damaged items helpers', () => {
  it('maps inventory categories to damaged categories', () => {
    expect(damagedCategoryForProduct('mobile', 'iPhone 12')).toBe('mobile');
    expect(damagedCategoryForProduct('computer', 'لابتوب')).toBe('computer');
    expect(damagedCategoryForProduct('device', 'تلفزيون')).toBe('device');
    expect(damagedCategoryForProduct('mobile_acc', 'جراب')).toBe('accessory');
    expect(damagedCategoryForProduct('mobile_acc', 'كيبل HDMI')).toBe('cable');
    expect(damagedCategoryForProduct('car_spare', 'فلتر')).toBe('other');
  });

  it('counts only losses inside the current month', () => {
    const now = new Date(2026, 10, 15);
    const items = [
      { date: '2026-11-01', totalLoss: 100 },
      { date: '2026-11-30', totalLoss: 50 },
      { date: '2026-12-01', totalLoss: 999 },
      { date: '2026-10-31', totalLoss: 999 },
      { date: '', totalLoss: 999 },
    ];
    expect(totalLossInMonth(items, now)).toBe(150);
  });
});

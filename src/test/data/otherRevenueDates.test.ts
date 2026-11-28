import { describe, it, expect } from 'vitest';
import { normalizeRevenueDate } from '@/data/otherRevenueData';
import { fmtDate } from '@/lib/format';

describe('other revenue dates', () => {
  it('keeps valid ISO dates', () => {
    expect(normalizeRevenueDate('2026-03-15')).toBe('2026-03-15');
  });

  it('falls back to createdAt then today for legacy rows', () => {
    expect(normalizeRevenueDate('', '2025-01-02T10:00:00.000Z')).toBe('2025-01-02');
    expect(normalizeRevenueDate(null, null)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('never renders Invalid Date', () => {
    expect(fmtDate('', '2025-01-02T10:00:00.000Z')).not.toContain('Invalid');
    expect(fmtDate('not-a-date')).not.toContain('Invalid');
  });
});

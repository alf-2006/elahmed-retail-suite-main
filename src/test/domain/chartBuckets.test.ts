import { describe, expect, it } from 'vitest';
import { buildChartBuckets, parseDateKey, toDateKey } from '@/domain/chartBuckets';

describe('buildChartBuckets', () => {
    it('returns one bucket per day for a short range', () => {
        const buckets = buildChartBuckets('2026-11-03', '2026-12-02');
        expect(buckets).toHaveLength(30);
        expect(buckets[0]).toEqual({ start: '2026-11-03', end: '2026-11-03', label: '3/11', days: 1 });
        expect(buckets[buckets.length - 1].end).toBe('2026-12-02');
    });

    it('keeps a single day range working', () => {
        const buckets = buildChartBuckets('2026-12-02', '2026-12-02');
        expect(buckets).toHaveLength(1);
        expect(buckets[0].days).toBe(1);
    });

    it('aggregates a 90-day range into weekly buckets instead of truncating it', () => {
        const buckets = buildChartBuckets('2026-09-04', '2026-12-02');
        expect(buckets.length).toBeLessThanOrEqual(14);
        expect(buckets.reduce((sum, b) => sum + b.days, 0)).toBe(90);
        expect(buckets[buckets.length - 1].end).toBe('2026-12-02');
        expect(buckets.every((b) => b.days <= 7)).toBe(true);
    });

    it('covers a full year without gaps', () => {
        const buckets = buildChartBuckets('2025-12-03', '2026-12-02');
        expect(buckets.reduce((sum, b) => sum + b.days, 0)).toBe(365);
        for (let i = 1; i < buckets.length; i += 1) {
            const previousEnd = parseDateKey(buckets[i - 1].end)!;
            previousEnd.setDate(previousEnd.getDate() + 1);
            expect(toDateKey(previousEnd)).toBe(buckets[i].start);
        }
    });

    it('handles a range that is exactly the max number of points', () => {
        const buckets = buildChartBuckets('2026-10-01', '2026-12-02', 63);
        expect(buckets).toHaveLength(63);
        expect(buckets.every((b) => b.days === 1)).toBe(true);
    });

    it('switches to weekly buckets just above the limit', () => {
        const buckets = buildChartBuckets('2026-09-30', '2026-12-02', 62);
        expect(buckets.some((b) => b.days > 1)).toBe(true);
        expect(buckets.reduce((sum, b) => sum + b.days, 0)).toBe(64);
    });

    it('returns an empty list for an invalid or reversed range', () => {
        expect(buildChartBuckets('not-a-date', '2026-12-02')).toEqual([]);
        expect(buildChartBuckets('2026-12-02', '2026-11-01')).toEqual([]);
    });

    it('labels weekly buckets with the first day of the bucket', () => {
        const buckets = buildChartBuckets('2026-09-04', '2026-12-02');
        const last = buckets[buckets.length - 1];
        const start = parseDateKey(last.start)!;
        expect(last.label).toBe(`${start.getDate()}/${start.getMonth() + 1}`);
    });
});

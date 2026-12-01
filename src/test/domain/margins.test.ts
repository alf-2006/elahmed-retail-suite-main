import { describe, expect, it } from 'vitest';
import { grossMarginPct, marginPct, netMarginPct, roundPct } from '@/domain/margins';

describe('marginPct', () => {
    it('returns a one-decimal percentage', () => {
        expect(marginPct(300, 1000)).toBe(30);
        expect(marginPct(1, 3)).toBe(33.3);
    });

    it('returns 0 when there is no revenue', () => {
        expect(marginPct(100, 0)).toBe(0);
        expect(marginPct(100, -50)).toBe(0);
    });

    it('returns 0 for NaN or infinite inputs', () => {
        expect(marginPct(Number.NaN, 100)).toBe(0);
        expect(marginPct(100, Number.NaN)).toBe(0);
        expect(marginPct(100, Number.POSITIVE_INFINITY)).toBe(0);
    });

    it('keeps negative margins (losses) instead of clamping to zero', () => {
        expect(marginPct(-250, 1000)).toBe(-25);
    });
});

describe('grossMarginPct', () => {
    it('divides sales gross profit by net sales revenue', () => {
        expect(grossMarginPct(1500, 6000)).toBe(25);
    });

    it('returns 0 when sales revenue is zero after refunds', () => {
        expect(grossMarginPct(500, 0)).toBe(0);
    });
});

describe('netMarginPct', () => {
    it('uses every revenue stream in the denominator', () => {
        // ربح 7000 على إيراد 10000 مبيعات + 10000 صيانة = 35% مش 70%
        expect(netMarginPct(7000, [10000, 10000])).toBe(35);
    });

    it('ignores non-finite revenue parts', () => {
        expect(netMarginPct(500, [1000, Number.NaN, 0])).toBe(50);
    });

    it('returns 0 when all revenue parts are zero', () => {
        expect(netMarginPct(500, [0, 0, 0])).toBe(0);
    });

    it('keeps the margin below 100% when profit comes from other revenue', () => {
        const netProfit = 500;
        const salesRevenue = 200;
        const maintenanceRevenue = 800;
        expect(netMarginPct(netProfit, [salesRevenue, maintenanceRevenue])).toBe(50);
    });
});

describe('roundPct', () => {
    it('rounds to one decimal', () => {
        expect(roundPct(12.34)).toBe(12.3);
        expect(roundPct(12.35)).toBe(12.4);
        expect(roundPct(-12.36)).toBe(-12.4);
    });

    it('returns 0 for non-finite values', () => {
        expect(roundPct(Number.NaN)).toBe(0);
        expect(roundPct(Number.NEGATIVE_INFINITY)).toBe(0);
    });
});

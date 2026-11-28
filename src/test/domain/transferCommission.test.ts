import { describe, expect, it } from 'vitest';
import { computeTransferCommission, normalizeTransferSettings } from '@/domain/transferCommission';

describe('computeTransferCommission', () => {
    it('charges per-1000 fees proportionally', () => {
        expect(computeTransferCommission(500, 'per1000', 10)).toBe(5);
        expect(computeTransferCommission(1500, 'per1000', 10)).toBe(15);
        expect(computeTransferCommission(1234, 'per1000', 10)).toBe(12.34);
    });
    it('charges percentage and fixed fees', () => {
        expect(computeTransferCommission(1000, 'percentage', 1.5)).toBe(15);
        expect(computeTransferCommission(1000, 'fixed', 7)).toBe(7);
        expect(computeTransferCommission(50, 'fixed', 7)).toBe(7);
    });
    it('never returns a negative fee for invalid input', () => {
        expect(computeTransferCommission(1000, 'per1000', -10)).toBe(0);
        expect(computeTransferCommission(-100, 'per1000', 10)).toBe(0);
        expect(computeTransferCommission(1000, 'fixed', Number.NaN)).toBe(0);
    });
});

describe('normalizeTransferSettings', () => {
    it('reads the legacy bare array format', () => {
        const s = normalizeTransferSettings([{ id: 'v', name: 'فودافون', commission: 10 }]);
        expect(s.method).toBe('per1000');
        expect(s.providers).toHaveLength(1);
        expect(s.providers[0].commission).toBe(10);
    });
    it('persists method and clamps negative commissions to zero', () => {
        const s = normalizeTransferSettings({ method: 'percentage', providers: [{ name: 'بنك', commission: -5 }] });
        expect(s.method).toBe('percentage');
        expect(s.providers[0].commission).toBe(0);
    });
    it('drops unnamed providers and falls back on invalid methods', () => {
        const s = normalizeTransferSettings({ method: 'bogus', providers: [{ name: '  ' }, { name: 'أورنج', commission: '3' }] });
        expect(s.method).toBe('per1000');
        expect(s.providers).toHaveLength(1);
        expect(s.providers[0].commission).toBe(3);
    });
});

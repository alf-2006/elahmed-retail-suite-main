import { describe, expect, it } from 'vitest';
import { computeTransferCommission, normalizeTransferSettings, MAX_TRANSFER_COMMISSION } from '@/domain/transferCommission';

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

describe('transfer commission limits', () => {
    it('caps an absurd commission instead of storing 1e15', () => {
        const settings = normalizeTransferSettings({ method: 'fixed', providers: [{ id: 'a', name: 'فودافون', commission: 1e15 }] });
        expect(settings.providers[0].commission).toBe(MAX_TRANSFER_COMMISSION);
    });
    it('rejects negative and NaN commissions', () => {
        const settings = normalizeTransferSettings({ method: 'percentage', providers: [{ id: 'a', name: 'x', commission: -5 }, { id: 'b', name: 'y', commission: Number.NaN }] });
        expect(settings.providers.map((p) => p.commission)).toEqual([0, 0]);
    });
    it('computes a capped fee', () => {
        expect(computeTransferCommission(1000, 'fixed', 1e15)).toBe(MAX_TRANSFER_COMMISSION);
        expect(computeTransferCommission(1000, 'percentage', 10)).toBe(100);
    });
});

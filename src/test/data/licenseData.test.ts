import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';

beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
});

describe('licenseData', () => {
    it('starts the trial on first run and persists the start date', async () => {
        const { ensureTrialStarted, getLicenseRecord } = await import('@/data/licenseData');
        const record = ensureTrialStarted(new Date('2026-03-01T09:00:00.000Z'));
        expect(record.trialStartedAt).toBe('2026-03-01T09:00:00.000Z');
        expect(getLicenseRecord().trialStartedAt).toBe(record.trialStartedAt);

        const again = ensureTrialStarted(new Date('2026-03-05T09:00:00.000Z'));
        expect(again.trialStartedAt).toBe('2026-03-01T09:00:00.000Z');
    });

    it('reports trial state and days left', async () => {
        const { ensureTrialStarted, getLicenseState } = await import('@/data/licenseData');
        ensureTrialStarted(new Date('2026-03-01T09:00:00.000Z'));
        const state = getLicenseState(new Date('2026-03-08T09:00:00.000Z'));
        expect(state.status).toBe('trial');
        expect(state.daysLeft).toBe(7);
    });

    it('expires after the trial and does not restart on a new call', async () => {
        const { ensureTrialStarted, getLicenseState } = await import('@/data/licenseData');
        ensureTrialStarted(new Date('2026-03-01T09:00:00.000Z'));
        const state = getLicenseState(new Date('2026-04-10T09:00:00.000Z'));
        expect(state.status).toBe('expired');
        expect(localStorage.getItem(STORAGE_KEYS.LICENSE)).toContain('2026-03-01');
    });

    it('activates with a key generated for the current machine', async () => {
        const { activateWithKey, getLicenseState, getCurrentMachineId } = await import('@/data/licenseData');
        const { licenseKeyForMachine } = await import('@/domain/licensing');
        const machineId = getCurrentMachineId();
        expect(machineId).toBeTruthy();

        const state = activateWithKey(licenseKeyForMachine(machineId));
        expect(state.status).toBe('active');
        expect(getLicenseState(new Date('2035-01-01T00:00:00.000Z')).status).toBe('active');
    });

    it('throws when activating with a key for another machine', async () => {
        const { activateWithKey } = await import('@/data/licenseData');
        const { licenseKeyForMachine } = await import('@/domain/licensing');
        expect(() => activateWithKey(licenseKeyForMachine('someone-elses-pc'))).toThrow('غير صحيح');
        expect(localStorage.getItem(STORAGE_KEYS.LICENSE) ?? '').not.toContain('GX-');
    });

    it('updates lastSeenAt while on trial', async () => {
        const { ensureTrialStarted, getLicenseState } = await import('@/data/licenseData');
        ensureTrialStarted(new Date('2026-03-01T09:00:00.000Z'));
        getLicenseState(new Date('2026-03-02T09:00:00.000Z'));
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.LICENSE) ?? '{}');
        expect(stored.lastSeenAt).toBe('2026-03-02T09:00:00.000Z');
    });
});

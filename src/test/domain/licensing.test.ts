import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { hmacSha256Hex, sha256Hex } from '@/domain/sha256';
import {
    activateLicense,
    evaluateLicense,
    formatLicenseKey,
    licenseKeyForMachine,
    normalizeLicenseKey,
    startTrial,
    touchLastSeen,
    TRIAL_DAYS,
    verifyLicenseKey,
    type LicenseRecord,
} from '@/domain/licensing';

const machine = 'machine-abc-123';
const secret = 'test-secret';

describe('sha256', () => {
    it('matches known FIPS vectors', () => {
        expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
        expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    });

    it('hmac matches node crypto', () => {
        expect(hmacSha256Hex('key', 'The quick brown fox jumps over the lazy dog')).toBe(
            createHmac('sha256', 'key').update('The quick brown fox jumps over the lazy dog').digest('hex'),
        );
    });
});

describe('license key format', () => {
    it('normalizes separators and prefix', () => {
        expect(normalizeLicenseKey('gx-abcd-efgh-2345-6789')).toBe('ABCDEFGH23456789');
        expect(normalizeLicenseKey('GX ABCDEFGH23456789')).toBe('ABCDEFGH23456789');
    });

    it('formats in GX-XXXX groups', () => {
        expect(formatLicenseKey('abcdefgh23456789')).toBe('GX-ABCD-EFGH-2345-6789');
    });

    it('produces a stable key per machine', () => {
        const key = licenseKeyForMachine(machine, secret);
        expect(key).toMatch(/^GX(-[0-9A-Z]{4}){4}$/);
        expect(licenseKeyForMachine(machine, secret)).toBe(key);
        expect(licenseKeyForMachine('other-machine', secret)).not.toBe(key);
        expect(licenseKeyForMachine(machine, 'another-secret')).not.toBe(key);
    });

    it('matches the vendor keygen script algorithm', () => {
        const digest = createHmac('sha256', secret).update(`elahmed-license:${machine}`, 'utf8').digest();
        const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
        let bits = 0;
        let value = 0;
        let body = '';
        for (let i = 0; i < digest.length && body.length < 16; i += 1) {
            value = (value << 8) | digest[i];
            bits += 8;
            while (bits >= 5 && body.length < 16) {
                body += alphabet[(value >>> (bits - 5)) & 31];
                bits -= 5;
            }
        }
        body = body.padEnd(16, '0');
        expect(licenseKeyForMachine(machine, secret)).toBe(formatLicenseKey(body));
    });

    it('rejects empty machine ids', () => {
        expect(licenseKeyForMachine('', secret)).toBe('');
        expect(verifyLicenseKey('GX-ABCD-EFGH-2345-6789', '', secret)).toBe(false);
    });
});

describe('verifyLicenseKey', () => {
    it('accepts the machine key with any separator style', () => {
        const key = licenseKeyForMachine(machine, secret);
        expect(verifyLicenseKey(key, machine, secret)).toBe(true);
        expect(verifyLicenseKey(key.replace(/-/g, ' ').toLowerCase(), machine, secret)).toBe(true);
    });

    it('rejects a key from another machine or secret', () => {
        const otherKey = licenseKeyForMachine('another-machine', secret);
        expect(verifyLicenseKey(otherKey, machine, secret)).toBe(false);
        expect(verifyLicenseKey(licenseKeyForMachine(machine, 'x'), machine, secret)).toBe(false);
    });

    it('rejects short or malformed keys', () => {
        expect(verifyLicenseKey('GX-ABCD', machine, secret)).toBe(false);
        expect(verifyLicenseKey('', machine, secret)).toBe(false);
    });
});

describe('trial lifecycle', () => {
    const day = 24 * 60 * 60 * 1000;
    const start = new Date('2026-01-01T10:00:00.000Z');

    it('starts with not_started and full days', () => {
        const state = evaluateLicense({}, machine, start, secret);
        expect(state.status).toBe('not_started');
        expect(state.daysLeft).toBe(TRIAL_DAYS);
    });

    it('starts the trial once and keeps the start date', () => {
        const first = startTrial(start, {});
        const second = startTrial(new Date(start.getTime() + day), first);
        expect(second.trialStartedAt).toBe(start.toISOString());
    });

    it('counts down the remaining days', () => {
        const record = startTrial(start, {});
        expect(evaluateLicense(record, machine, new Date(start.getTime() + 9 * day), secret).daysLeft).toBe(5);
        expect(evaluateLicense(record, machine, new Date(start.getTime() + 9 * day), secret).status).toBe('trial');
    });

    it('expires after the trial period', () => {
        const record = startTrial(start, {});
        const state = evaluateLicense(record, machine, new Date(start.getTime() + TRIAL_DAYS * day + 1000), secret);
        expect(state.status).toBe('expired');
        expect(state.daysLeft).toBe(0);
    });

    it('is still trial on the last minute of the last day', () => {
        const record = startTrial(start, {});
        const state = evaluateLicense(record, machine, new Date(start.getTime() + TRIAL_DAYS * day - 60_000), secret);
        expect(state.status).toBe('trial');
        expect(state.daysLeft).toBe(1);
    });

    it('does not extend the trial when the clock is rolled back', () => {
        const record = touchLastSeen(startTrial(start, {}), new Date(start.getTime() + 10 * day));
        const state = evaluateLicense(record, machine, new Date(start.getTime() - 30 * day), secret);
        expect(state.clockRolledBack).toBe(true);
        // آخر تشغيل معروف يوم 10 → باقي 4 أيام، مش 14 من جديد
        expect(state.daysLeft).toBe(4);
        expect(state.status).toBe('trial');
    });
});

describe('clock rollback hardening', () => {
    const start = new Date('2026-01-01T00:00:00.000Z');
    const day = 24 * 60 * 60 * 1000;
    it('does not restore days after the trial already expired', () => {
        const record = touchLastSeen(startTrial(start, {}), new Date(start.getTime() + 15 * day));
        const state = evaluateLicense(record, machine, new Date(start.getTime() + 2 * day), secret);
        expect(state.clockRolledBack).toBe(true);
        expect(state.status).toBe('expired');
        expect(state.daysLeft).toBe(0);
    });
    it('never moves lastSeenAt backwards', () => {
        const record = touchLastSeen(startTrial(start, {}), new Date(start.getTime() + 10 * day));
        const touched = touchLastSeen(record, new Date(start.getTime() + day));
        expect(touched.lastSeenAt).toBe(record.lastSeenAt);
    });
    it('tolerates small NTP-sized jumps without flagging a rollback', () => {
        const record = touchLastSeen(startTrial(start, {}), new Date(start.getTime() + 2 * day));
        const state = evaluateLicense(record, machine, new Date(start.getTime() + 2 * day - 60_000), secret);
        expect(state.clockRolledBack).toBe(false);
        expect(state.daysLeft).toBe(12);
    });
});
describe('activateLicense', () => {
    const now = new Date('2026-02-01T00:00:00.000Z');

    it('activates with the correct key', () => {
        const record: LicenseRecord = startTrial(new Date('2026-01-01T00:00:00.000Z'), {});
        const activated = activateLicense(record, licenseKeyForMachine(machine, secret), machine, now, secret);
        expect(activated.licenseKey).toBe(licenseKeyForMachine(machine, secret));
        expect(evaluateLicense(activated, machine, now, secret).status).toBe('active');
    });

    it('keeps working long after the trial would have expired', () => {
        const record = activateLicense({}, licenseKeyForMachine(machine, secret), machine, now, secret);
        const later = new Date('2030-01-01T00:00:00.000Z');
        expect(evaluateLicense(record, machine, later, secret).status).toBe('active');
    });

    it('throws Arabic errors for empty, incomplete and wrong keys', () => {
        expect(() => activateLicense({}, '', machine, now, secret)).toThrow('أدخل مفتاح التفعيل');
        expect(() => activateLicense({}, 'GX-ABCD', machine, now, secret)).toThrow('غير مكتمل');
        expect(() => activateLicense({}, licenseKeyForMachine('other', secret), machine, now, secret)).toThrow('غير صحيح');
    });

    it('rejects a key that becomes invalid on another machine', () => {
        const key = licenseKeyForMachine(machine, secret);
        const record = activateLicense({}, key, machine, now, secret);
        expect(evaluateLicense(record, 'different-machine', now, secret).status).not.toBe('active');
    });
});

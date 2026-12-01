// ============================================================
// ELAHMED RETAIL OS — License storage
// Keeps the licensing record in localStorage (web + Electron renderer).
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import {
  activateLicense,
  evaluateLicense,
  startTrial,
  touchLastSeen,
  type LicenseRecord,
  type LicenseState,
} from '@/domain/licensing';
import { getMachineId } from '@/data/machineId';

export function getLicenseRecord(): LicenseRecord {
  const record = getStorageItem<LicenseRecord>(STORAGE_KEYS.LICENSE, {});
  return record && typeof record === 'object' ? record : {};
}

export function saveLicenseRecord(record: LicenseRecord): void {
  setStorageItem(STORAGE_KEYS.LICENSE, record);
}

/** أول تشغيل: بدء الفترة التجريبية لو لسه ما بدأتش. */
export function ensureTrialStarted(now: Date = new Date()): LicenseRecord {
  const record = getLicenseRecord();
  if (record.trialStartedAt || record.licenseKey) return record;
  const started = startTrial(now, record);
  saveLicenseRecord(started);
  return started;
}

export function getLicenseState(now: Date = new Date()): LicenseState {
  const record = ensureTrialStarted(now);
  const state = evaluateLicense(record, getMachineId(), now);
  // بنحدّث آخر تشغيل عشان كشف رجوع الساعة في المرة الجاية
  if (state.status !== 'active') {
    const touched = touchLastSeen(record, now);
    if (touched.lastSeenAt !== record.lastSeenAt) saveLicenseRecord(touched);
  }
  return state;
}

export function activateWithKey(key: string, now: Date = new Date()): LicenseState {
  const record = ensureTrialStarted(now);
  const activated = activateLicense(record, key, getMachineId(), now);
  saveLicenseRecord(activated);
  return evaluateLicense(activated, getMachineId(), now);
}

export function getCurrentMachineId(): string {
  return getMachineId();
}

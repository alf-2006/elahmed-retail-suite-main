// ============================================================
// ELAHMED RETAIL OS — License storage
// License decisions must distinguish absent data from unreadable data.
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { setStorageItem } from '@/lib/localStorageHelper';
import {
  activateLicense,
  canUseLicensedFeatures,
  evaluateLicense,
  startTrial,
  touchLastSeen,
  type LicenseRecord,
  type LicenseState,
} from '@/domain/licensing';
import { getMachineId } from '@/data/machineId';

const sourceError = () => new Error('تعذر التحقق من بيانات الترخيص — أعد المحاولة دون حذف بيانات المتجر.');

export function getLicenseRecord(): LicenseRecord {
  // The general storage helper intentionally falls back on read/JSON errors.
  // That is unsafe here: fallback {} would start a new trial over unknown data.
  let value: unknown;
  if (window.electron?.ipcRenderer) {
    const result = window.electron.ipcRenderer.sendSync('store-get-checked', STORAGE_KEYS.LICENSE) as
      { ok?: boolean; found?: boolean; value?: unknown } | null | undefined;
    if (!result || result.ok !== true || typeof result.found !== 'boolean' || !Object.prototype.hasOwnProperty.call(result, 'value')) throw sourceError();
    if (!result.found) return {}; // confirmed absence only, not a stored JSON null
    value = result.value;
  } else {
    const raw = localStorage.getItem(STORAGE_KEYS.LICENSE);
    if (raw === null) return {};
    value = JSON.parse(raw) as unknown;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw sourceError();
  const record = value as LicenseRecord;
  for (const key of ['trialStartedAt', 'lastSeenAt', 'activatedAt'] as const) {
    const date = record[key];
    if (date !== undefined && date !== null && (typeof date !== 'string' || !Number.isFinite(Date.parse(date)))) throw sourceError();
  }
  if (record.licenseKey !== undefined && record.licenseKey !== null && typeof record.licenseKey !== 'string') throw sourceError();
  return record;
}

export function saveLicenseRecord(record: LicenseRecord): void {
  if (window.electron?.ipcRenderer) {
    if (window.electron.ipcRenderer.sendSync('store-set', STORAGE_KEYS.LICENSE, record) !== true) throw sourceError();
    window.dispatchEvent(new CustomEvent('local-storage', { detail: { key: STORAGE_KEYS.LICENSE } }));
    return;
  }
  setStorageItem(STORAGE_KEYS.LICENSE, record);
}

/** أول تشغيل: بدء الفترة التجريبية لو لسه ما بدأتش. */
export function ensureTrialStarted(now: Date = new Date()): LicenseRecord {
  const record = getLicenseRecord();
  if (record.trialStartedAt || record.licenseKey) return record;
  // A partially unreadable prior record is not a confirmed first run.
  if (record.lastSeenAt || record.activatedAt) throw sourceError();
  const started = startTrial(now, record);
  saveLicenseRecord(started);
  return started;
}

export function getLicenseState(now: Date = new Date()): LicenseState {
  const record = ensureTrialStarted(now);
  const state = evaluateLicense(record, record.licenseKey ? getCurrentMachineId(false) : '', now);
  // Do not change trusted time during a denied/unknown decision.
  if (state.status === 'trial' && !state.clockRolledBack) {
    const touched = touchLastSeen(record, now);
    if (touched.lastSeenAt !== record.lastSeenAt) saveLicenseRecord(touched);
  }
  return state;
}

/** Fresh read at the synchronous sale boundary: never initializes or touches a trial. */
export function assertSaleLicense(now: Date = new Date()): void {
  const record = getLicenseRecord();
  if (!record.trialStartedAt && !record.licenseKey) throw sourceError();
  // Trial evaluation does not require creating a machine identity. Activated
  // licenses must be checked against the current persisted identity, read-only.
  const machineId = record.licenseKey ? localStorage.getItem(STORAGE_KEYS.MACHINE_ID) : '';
  if (record.licenseKey && !machineId) throw sourceError();
  if (!canUseLicensedFeatures(evaluateLicense(record, machineId ?? '', now))) {
    throw new Error('لا يمكن إتمام البيع قبل التحقق من الترخيص أو تفعيل النسخة. بقيت المسودة دون تغيير.');
  }
}

export function activateWithKey(key: string, now: Date = new Date()): LicenseState {
  const record = getLicenseRecord();
  const machineId = getCurrentMachineId();
  const activated = activateLicense(record, key, machineId, now);
  saveLicenseRecord(activated);
  return evaluateLicense(activated, machineId, now);
}

export function getCurrentMachineId(createIfMissing = true): string {
  // Prefer recovered persisted identity to the generic audit helper's cache.
  // Never manufacture/cache a replacement when the source cannot be read.
  const stored = localStorage.getItem(STORAGE_KEYS.MACHINE_ID);
  return stored || (createIfMissing ? getMachineId() : '');
}

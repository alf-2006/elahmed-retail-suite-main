// ============================================================
// ELAHMED RETAIL OS — Licensing & trial
//
// - فترة تجريبية 14 يوم تبدأ أول تشغيل.
// - مفتاح التفعيل مربوط بجهاز واحد: HMAC-SHA256(secret, machineId) مختصر
//   لـ 16 حرف على شكل GX-XXXX-XXXX-XXXX-XXXX.
// - أي رجوع لساعة الجهاز لورا مش بيطوّل الفترة التجريبية.
// ============================================================

import { hmacSha256Bytes, utf8Bytes } from './sha256';

export const TRIAL_DAYS = 14;
export const LICENSE_KEY_PREFIX = 'GX';
const KEY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32 (بدون I,L,O,U)
const KEY_GROUPS = 4;
const KEY_GROUP_SIZE = 4;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** سماحية صغيرة لفرق ثواني بين الأجهزة/NTP قبل ما نعتبر الساعة رجعت لورا */
export const CLOCK_TOLERANCE_MS = 5 * 60 * 1000;

/** السر بيتبني وقت البناء من متغير البيئة، والقيمة الافتراضية للتطوير. */
export const LICENSE_SECRET: string =
  (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env?.VITE_LICENSE_SECRET) ||
  'GLEAMEX-DEV-SECRET-2026';

export type LicenseStatus = 'not_started' | 'trial' | 'active' | 'expired';

export interface LicenseRecord {
  trialStartedAt?: string | null;
  licenseKey?: string | null;
  activatedAt?: string | null;
  /** آخر تشغيل معروف — لكشف رجوع الساعة */
  lastSeenAt?: string | null;
}

export interface LicenseState {
  status: LicenseStatus;
  daysLeft: number;
  trialEndsAt: string | null;
  licenseKey: string | null;
  clockRolledBack: boolean;
}

/** Only a completed, affirmative license decision permits protected work. */
export function canUseLicensedFeatures(state: LicenseState | null | undefined): boolean {
  return state?.status === 'active'
    || (state?.status === 'trial' && state.daysLeft > 0 && state.clockRolledBack === false);
}

function toTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

/** توحيد المفتاح: حروف كبيرة بدون شرطات/مسافات. */
export function normalizeLicenseKey(input: string): string {
  return String(input ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/^GX/, '');
}

/** تنسيق العرض GX-XXXX-XXXX-XXXX-XXXX */
export function formatLicenseKey(raw: string): string {
  const body = normalizeLicenseKey(raw).slice(0, KEY_GROUPS * KEY_GROUP_SIZE);
  const groups: string[] = [];
  for (let i = 0; i < body.length; i += KEY_GROUP_SIZE) {
    groups.push(body.slice(i, i + KEY_GROUP_SIZE));
  }
  return [LICENSE_KEY_PREFIX, ...groups].join('-');
}

function base32Encode(bytes: Uint8Array, chars: number): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length && output.length < chars; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5 && output.length < chars) {
      output += KEY_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return output.padEnd(chars, '0');
}

/** المفتاح المتوقع لجهاز معين. */
export function licenseKeyForMachine(machineId: string, secret: string = LICENSE_SECRET): string {
  const normalizedMachine = String(machineId ?? '').trim();
  if (!normalizedMachine) return '';
  const digest = hmacSha256Bytes(utf8Bytes(secret), utf8Bytes(`elahmed-license:${normalizedMachine}`));
  return formatLicenseKey(base32Encode(digest, KEY_GROUPS * KEY_GROUP_SIZE));
}

/** مقارنة ثابتة الوقت لتقليل تسريب المعلومات. */
function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

export function verifyLicenseKey(key: string, machineId: string, secret: string = LICENSE_SECRET): boolean {
  const normalized = normalizeLicenseKey(key);
  if (normalized.length !== KEY_GROUPS * KEY_GROUP_SIZE) return false;
  const expected = normalizeLicenseKey(licenseKeyForMachine(machineId, secret));
  if (!expected) return false;
  return safeEqual(normalized, expected);
}

export function startTrial(now: Date = new Date(), record: LicenseRecord = {}): LicenseRecord {
  if (record.trialStartedAt) return record;
  return {
    ...record,
    trialStartedAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
  };
}

/**
 * حالة الترخيص الحالية. لو الساعة رجعت لورا عن آخر تشغيل معروف، بنحسب
 * الفترة كأن الساعة لسه على آخر تشغيل (يعني مفيش تمديد) وبنعلّم على الحالة.
 * قبل كده كان المقارنة ببداية التجربة بس، فأي رجوع لورا قبل تاريخ البداية
 * كان بيرجّع التجربة كاملة 14 يوم من جديد.
 */
export function evaluateLicense(
  record: LicenseRecord,
  machineId: string,
  now: Date = new Date(),
  secret: string = LICENSE_SECRET,
): LicenseState {
  const nowTime = now.getTime();
  const licenseKey = record.licenseKey ?? null;
  if (licenseKey && verifyLicenseKey(licenseKey, machineId, secret)) {
    return {
      status: 'active',
      daysLeft: Number.POSITIVE_INFINITY,
      trialEndsAt: null,
      licenseKey,
      clockRolledBack: false,
    };
  }

  const startedAt = toTime(record.trialStartedAt);
  if (startedAt === null) {
    return { status: 'not_started', daysLeft: TRIAL_DAYS, trialEndsAt: null, licenseKey, clockRolledBack: false };
  }

  const trialEnds = startedAt + TRIAL_DAYS * MS_PER_DAY;
  const lastSeenAt = toTime(record.lastSeenAt);
  const trustedNow = Math.max(startedAt, lastSeenAt ?? 0);
  const clockRolledBack = nowTime + CLOCK_TOLERANCE_MS < trustedNow;
  const effectiveNow = Math.max(nowTime, trustedNow);
  const remainingMs = trialEnds - effectiveNow;
  const daysLeft = Math.max(0, Math.ceil(remainingMs / MS_PER_DAY));

  return {
    status: remainingMs > 0 ? 'trial' : 'expired',
    daysLeft,
    trialEndsAt: new Date(trialEnds).toISOString(),
    licenseKey,
    clockRolledBack,
  };
}

/** تفعيل مفتاح: بيرمي خطأ برسالة عربية لو المفتاح غلط أو بتاع جهاز تاني. */
export function activateLicense(
  record: LicenseRecord,
  key: string,
  machineId: string,
  now: Date = new Date(),
  secret: string = LICENSE_SECRET,
): LicenseRecord {
  const normalized = normalizeLicenseKey(key);
  if (!normalized) throw new Error('أدخل مفتاح التفعيل');
  if (normalized.length !== KEY_GROUPS * KEY_GROUP_SIZE) {
    throw new Error('مفتاح التفعيل غير مكتمل — لازم يكون GX و4 مجموعات من 4 حروف');
  }
  if (!verifyLicenseKey(normalized, machineId, secret)) {
    throw new Error('مفتاح التفعيل غير صحيح أو يخص جهازًا آخر');
  }
  return {
    ...record,
    licenseKey: formatLicenseKey(normalized),
    activatedAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
  };
}

/** تحديث آخر تشغيل (لكشف رجوع الساعة في التشغيلات القادمة). */
export function touchLastSeen(record: LicenseRecord, now: Date = new Date()): LicenseRecord {
  const previous = toTime(record.lastSeenAt);
  // آخر تشغيل ما يرجعش لورا أبدًا — لو رجعت الساعة نفضل محتفظين بأكبر وقت شفناه
  if (previous !== null && now.getTime() < previous) return record;
  return { ...record, lastSeenAt: now.toISOString() };
}

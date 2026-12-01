// ============================================================
// ELAHMED RETAIL OS — Cross-tab lock
//
// عمليتين في تبويبين مختلفين (مثلاً تنفيذ مرتجع لنفس الفاتورة) كانوا ممكن
// يقرأوا نفس البيانات قبل ما أي واحد فيهم يكتب، فيتكرر الاسترداد. localStorage
// متزامن داخل التبويب، فقفل قصير المدة بيقلل نافذة التزامن دي لدرجة تكاد تنعدم.
// القفل مش بديل عن إعادة قراءة البيانات، هو طبقة إضافية فوقها.
// ============================================================

export class LockBusyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LockBusyError';
  }
}

interface LockRecord {
  token: string;
  expiresAt: number;
}

export interface LockOptions {
  ttlMs?: number;
  now?: () => number;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

const DEFAULT_TTL_MS = 10_000;

function resolveStorage(options: LockOptions): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  if (options.storage !== undefined) return options.storage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readLock(storage: Pick<Storage, 'getItem'>, key: string): LockRecord | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LockRecord>;
    if (!parsed || typeof parsed.token !== 'string' || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    return { token: parsed.token, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

/**
 * محاولة أخذ القفل. بترجع دالة تحرير، أو null لو القفل مأخوذ بواسطة عملية
 * تانية لسه شغالة. القفل المتروك (تبويب اتقفل فجأة) بينتهي تلقائيًا بعد ttlMs.
 */
export function tryAcquireLock(
  key: string,
  options: LockOptions = {}
): (() => void) | null {
  const storage = resolveStorage(options);
  if (!storage) return () => {}; // مفيش localStorage: منقفلش الشغل خالص

  const now = options.now ?? (() => Date.now());
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;
  const token = `${now()}-${Math.random().toString(36).slice(2)}`;

  const existing = readLock(storage, key);
  if (existing && existing.expiresAt > now()) {
    return null;
  }

  const record: LockRecord = { token, expiresAt: now() + ttl };
  try {
    storage.setItem(key, JSON.stringify(record));
  } catch {
    return () => {};
  }

  // تأكيد إن احنا اللي ماسكين القفل (تبويب تاني ممكن يكون كتب فوقنا)
  const confirmed = readLock(storage, key);
  if (!confirmed || confirmed.token !== token) return null;

  return () => {
    const current = readLock(storage, key);
    if (current && current.token === token) {
      try {
        storage.removeItem(key);
      } catch {
        // تجاهل: القفل هينتهي لوحده بعد ttl
      }
    }
  };
}

/**
 * تنفيذ عملية داخل قفل. لو القفل مشغول بنرمي LockBusyError برسالة عربية
 * عشان الشاشة تقول للكاشير يستنى لحظة.
 */
export function withLock<T>(key: string, fn: () => T, options: LockOptions = {}): T {
  const release = tryAcquireLock(key, options);
  if (!release) {
    throw new LockBusyError('عملية تانية بتتم على نفس الفاتورة دلوقتي — استنى لحظة وحاول تاني');
  }
  try {
    return fn();
  } finally {
    release();
  }
}

/** نسخة غير متزامنة من withLock: القفل بيفضل ماسك لحد ما الـ Promise تخلص */
export async function withLockAsync<T>(
  key: string,
  fn: () => Promise<T>,
  options: LockOptions = {}
): Promise<T> {
  const release = tryAcquireLock(key, options);
  if (!release) {
    throw new LockBusyError('عملية تانية بتتم على نفس الفاتورة دلوقتي — استنى لحظة وحاول تاني');
  }
  try {
    return await fn();
  } finally {
    release();
  }
}

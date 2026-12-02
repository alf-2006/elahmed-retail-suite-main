// ============================================================
// storageLock.ts — قفل قصير بين تبويبات المتصفح
// ============================================================
// تبويبان بيفتحوا نقطة البيع مع بعض بيقروا نفس القائمة من localStorage
// ويكتب كل واحد نسخته، فآخر كتابة بتشيل شغل التاني (lost update).
// القفل هنا بيمنع القراءة/الكتابة المتزامنة، والـTTL بيمنع إن قفل قديم
// (تبويب اتقفل في نص العملية) يعطّل الشغل للأبد.
export interface StorageLockOptions {
  /** مدة صلاحية القفل لو صاحبه ما سابوش (مللي ثانية) */
  ttlMs?: number;
  /** أقصى وقت انتظار قبل تنفيذ العملية بدون قفل */
  waitMs?: number;
}

const DEFAULT_TTL_MS = 2000;
const DEFAULT_WAIT_MS = 400;

function spinWait(ms: number): void {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* انتظار قصير جدًا بدون setTimeout حتى يبقى الحفظ متزامنًا */
  }
}

export function withStorageLock<T>(lockKey: string, fn: () => T, options: StorageLockOptions = {}): T {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;
  if (typeof localStorage === 'undefined') return fn();
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + waitMs;
  let acquired = false;
  while (Date.now() < deadline) {
    try {
      const raw = localStorage.getItem(lockKey);
      const current = raw ? (JSON.parse(raw) as { token?: string; at?: number }) : null;
      if (!current || !current.at || Date.now() - current.at > ttlMs) {
        localStorage.setItem(lockKey, JSON.stringify({ token, at: Date.now() }));
        const check = localStorage.getItem(lockKey);
        if (check && (JSON.parse(check) as { token?: string }).token === token) {
          acquired = true;
          break;
        }
      }
    } catch {
      break;
    }
    spinWait(10);
  }
  try {
    return fn();
  } finally {
    if (acquired) {
      try {
        const raw = localStorage.getItem(lockKey);
        if (raw && (JSON.parse(raw) as { token?: string }).token === token) {
          localStorage.removeItem(lockKey);
        }
      } catch {
        /* ignore */
      }
    }
  }
}

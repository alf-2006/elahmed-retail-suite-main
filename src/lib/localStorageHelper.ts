import { purchaseReturnStorageRaw } from './purchaseReturnStorage';
// ============================================================
// LocalStorage Helper — Type-safe get/set with error handling
// ============================================================
import { removeSaleStorage, writeSaleStorage } from './saleWriteJournal';

/**
 * Read and parse a JSON value from localStorage.
 * Returns `fallback` if key is missing or data is corrupt.
 */
export function getStorageItem<T>(key: string, fallback: T): T {
    // مهام مؤجلة (setTimeout) قد تنفذ بعد إغلاق بيئة الاختبار/الخادم
    if (typeof window === 'undefined') return fallback;
    try {
        if (window.electron && window.electron.ipcRenderer) {
            const data = window.electron.ipcRenderer.sendSync('store-get', key);
            if (data !== null && data !== undefined) return data as T;
            return fallback;
        }

        const raw = purchaseReturnStorageRaw(key);
        if (raw === null) return fallback;
        return JSON.parse(raw) as T;
    } catch (e) {
        // لا نمحو البيانات التالفة بصمت: نحتفظ بنسخة خام حتى يمكن استرجاعها يدويًا
        try {
            const raw = purchaseReturnStorageRaw(key);
            if (raw !== null) {
                localStorage.setItem(`${key}__corrupt_${Date.now()}`, raw);
            }
        } catch {
            // التخزين ممتلئ بالفعل — لا شيء إضافي يمكن فعله
        }
        console.error(`[localStorage] ⚠ البيانات المحفوظة تحت "${key}" تالفة — تم تجاهلها`, e);
        return fallback;
    }
}

/**
 * Serialize and save a value to localStorage.
 * #19 FIX: Checks storage usage and warns when approaching limits.
 */
function dispatchStorageEvent(key: string): void {
    window.dispatchEvent(new CustomEvent('local-storage', { detail: { key } }));
}

export function setStorageItem<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    if (window.electron && window.electron.ipcRenderer) {
        try {
            window.electron.ipcRenderer.sendSync('store-set', key, value);
            dispatchStorageEvent(key);
            return;
        } catch (e) {
            console.error(`[localStorage] ⚠ Failed to save key "${key}" through Electron`, e);
            throw new Error(`تعذر حفظ البيانات في قاعدة البيانات (${key}). حاول مرة أخرى.`);
        }
    }

    const data = JSON.stringify(value);
    try {
        writeSaleStorage(key, data);
        dispatchStorageEvent(key);
    } catch (e) {
        console.error(`[localStorage] ⚠ Failed to save key "${key}" — storage may be full!`, e);
        // لا نبتلع الخطأ: الاستدعاء (مثل حفظ فاتورة بيع) يجب أن يعرف أن
        // البيانات لم تُحفظ فعلًا، وإلا فالبيع "ينجح" ويضيع.
        const errorName = e instanceof Error || e instanceof DOMException ? e.name : '';
        const isQuota = errorName === 'QuotaExceededError' || errorName === 'NS_ERROR_DOM_QUOTA_REACHED';
        throw new Error(
            isQuota
                ? `مساحة التخزين ممتلئة — لم يتم حفظ البيانات (${key}). احذف بيانات قديمة أو خذ نسخة احتياطية ثم أعد المحاولة.`
                : `تعذر حفظ البيانات (${key}). حاول مرة أخرى.`,
        );
    }
    // Check storage usage (rough estimate)
    checkStorageUsage();
}

/** Estimate total localStorage usage and warn if high */
function checkStorageUsage(): void {
    try {
        let total = 0;
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key) {
                total += key.length + (localStorage.getItem(key)?.length || 0);
            }
        }
        const totalMB = total * 2 / (1024 * 1024); // chars are ~2 bytes each
        const MAX_MB = 5; // Most browsers allow 5MB
        const usagePercent = (totalMB / MAX_MB) * 100;

        // Only log in development - production should be silent
        if (import.meta.env.DEV) {
            if (usagePercent >= 90) {
                console.error(`[localStorage] 🔴 CRITICAL: ${usagePercent.toFixed(1)}% used (${totalMB.toFixed(2)}MB / ${MAX_MB}MB). Consider cleaning up data!`);
            } else if (usagePercent >= 70) {
                console.warn(`[localStorage] 🟡 WARNING: ${usagePercent.toFixed(1)}% used (${totalMB.toFixed(2)}MB / ${MAX_MB}MB).`);
            }
        }
    } catch {
        // Silently fail — not critical
    }
}

/**
 * Remove a key from localStorage.
 */
export function removeStorageItem(key: string): void {
    if (typeof window === 'undefined') return;
    if (window.electron && window.electron.ipcRenderer) {
        window.electron.ipcRenderer.sendSync('store-delete', key);
        dispatchStorageEvent(key);
        return;
    }
    removeSaleStorage(key);
    dispatchStorageEvent(key);
}

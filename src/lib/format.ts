// ============================================================
// Number formatting helpers (Arabic locale)
// ============================================================
export const fmt = (n: number) =>
    Math.abs(n) >= 1_000_000
        ? (n / 1_000_000).toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' م'
        : n.toLocaleString('ar-EG', { maximumFractionDigits: 2 });

// Accounting figures must not abbreviate millions or hide piastres.
const moneyFormat = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
export const fmtMoney = (n: number) => moneyFormat.format(n);

export const fmtFull = (n: number) => n.toLocaleString('ar-EG');

export const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) : '0');

/** تاريخ آمن للعرض: لو القيمة فارغة أو غير صالحة يرجع تاريخ الإنشاء أو اليوم بدل "Invalid Date". */
export const safeDate = (value: unknown, fallback?: unknown): Date => {
    const tryParse = (v: unknown): Date | null => {
        if (v === null || v === undefined || v === '') return null;
        const d = new Date(String(v));
        return Number.isNaN(d.getTime()) ? null : d;
    };
    return tryParse(value) ?? tryParse(fallback) ?? new Date();
};

export const fmtDate = (value: unknown, fallback?: unknown): string =>
    safeDate(value, fallback).toLocaleDateString('ar-EG');

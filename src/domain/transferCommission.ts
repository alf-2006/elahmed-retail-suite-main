/**
 * Transfer commission rules shared by the settings screen and the wallets page.
 * The settings screen used to persist a per-provider amount while the wallets
 * page ignored it completely, so transfers never charged the configured fee.
 */
export type CommissionMethod = 'per1000' | 'percentage' | 'fixed';

export interface TransferProvider {
    id: string;
    name: string;
    enabled: boolean;
    commission: number;
}

export interface TransferSettings {
    method: CommissionMethod;
    providers: TransferProvider[];
}

export const DEFAULT_TRANSFER_SETTINGS: TransferSettings = {
    method: 'per1000',
    providers: [
        { id: 'vodafone', name: 'فودافون كاش', enabled: true, commission: 10 },
        { id: 'etisalat', name: 'اتصالات كاش', enabled: true, commission: 10 },
        { id: 'orange', name: 'أورنج كاش', enabled: true, commission: 10 },
    ],
};

const METHODS: CommissionMethod[] = ['per1000', 'percentage', 'fixed'];

/** أعلى عمولة مسموحة لكل عملية تحويل (جنيه أو نسبة أو لكل 1000). */
export const MAX_TRANSFER_COMMISSION = 100_000;

function toNonNegative(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(MAX_TRANSFER_COMMISSION, Math.round(n * 100) / 100);
}

export function computeTransferCommission(amount: number, method: CommissionMethod, providerCommission: number): number {
    const value = toNonNegative(providerCommission);
    const base = Number.isFinite(amount) && amount > 0 ? amount : 0;
    if (value === 0 || base === 0) return 0;
    let raw = 0;
    if (method === 'per1000') raw = (base / 1000) * value;
    else if (method === 'percentage') raw = (base * value) / 100;
    else raw = value;
    return Math.round(raw * 100) / 100;
}

export function normalizeTransferSettings(raw: unknown): TransferSettings {
    // Backward compatibility: older builds stored a bare provider array.
    const source = Array.isArray(raw)
        ? { method: 'per1000', providers: raw }
        : raw && typeof raw === 'object'
            ? (raw as Partial<TransferSettings>)
            : {};
    const method = METHODS.includes(source.method as CommissionMethod)
        ? (source.method as CommissionMethod)
        : DEFAULT_TRANSFER_SETTINGS.method;
    const list = Array.isArray(source.providers) ? source.providers : [];
    const providers = list
        .map((p) => p as Partial<TransferProvider>)
        .filter((p) => String(p?.name ?? '').trim().length > 0)
        .map((p, index) => ({
            id: String(p.id ?? `provider-${index + 1}`),
            name: String(p.name).trim(),
            enabled: p.enabled !== false,
            commission: toNonNegative(p.commission),
        }));
    return { method, providers };
}

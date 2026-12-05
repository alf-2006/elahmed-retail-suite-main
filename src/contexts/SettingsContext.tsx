import React, { createContext, useContext, useState, useEffect } from 'react';
import { STORAGE_KEYS, APP_CONFIG } from '@/config';

interface Settings {
    companyName: string;
    companySuffix: string; // اختياري؛ لا نفترض شكلاً قانونياً
    branchName: string;
    branchAddress: string;
    shopPhone: string;
    printerName: string;
    logoUrl?: string;
    /** Default low-stock threshold (units) used when a product has no minStock */
    lowStockThreshold?: number;
    /** When false, the POS does not pre-block a sale on insufficient stock */
    blockSaleWithoutStock?: boolean;
}

interface SettingsContextType {
    settings: Settings;
    updateSettings: (newSettings: Partial<Settings>) => void;
}

const SETTINGS_KEY = STORAGE_KEYS.APP_SETTINGS;

const defaultSettings: Settings = {
    companyName: APP_CONFIG.DEFAULT_COMPANY_NAME,
    companySuffix: APP_CONFIG.DEFAULT_COMPANY_SUFFIX,
    branchName: APP_CONFIG.DEFAULT_BRANCH_NAME,
    branchAddress: APP_CONFIG.DEFAULT_BRANCH_ADDRESS,
    shopPhone: '',
    printerName: APP_CONFIG.DEFAULT_PRINTER_NAME,
    logoUrl: APP_CONFIG.DEFAULT_LOGO_URL,
    lowStockThreshold: 5,
    blockSaleWithoutStock: true,
};

export const SETTINGS_TEXT_LIMITS = {
    companyName: 60,
    companySuffix: 30,
    branchName: 60,
    branchAddress: 200,
    shopPhone: 25,
    printerName: 60,
} as const;

/** Migrate legacy backup keys before applying current defaults. */
function migrateLegacySettings(raw: Partial<Settings> | null | undefined): Partial<Settings> {
    const legacy = (raw ?? {}) as Partial<Settings> & {
        shopName?: unknown;
        storeName?: unknown;
        legalSuffix?: unknown;
    };
    const migrated: Partial<Settings> = { ...raw };
    if (!migrated.companyName?.trim()) {
        const legacyName = [legacy.shopName, legacy.storeName].find(
            (value): value is string => typeof value === 'string' && value.trim().length > 0,
        );
        if (legacyName) migrated.companyName = legacyName;
    }
    if (!migrated.companySuffix?.trim() && typeof legacy.legalSuffix === 'string' && legacy.legalSuffix.trim()) {
        migrated.companySuffix = legacy.legalSuffix;
    }
    return migrated;
}

/** Keeps stored settings within sane lengths so a 5000-char store name cannot break the layout or receipts. */
export function normalizeSettings(raw: Partial<Settings> | null | undefined): Settings {
    const merged = { ...defaultSettings, ...migrateLegacySettings(raw) };
    const text = (value: unknown, limit: number) => String(value ?? '').trim().slice(0, limit);
    const threshold = Math.round(Number(merged.lowStockThreshold));
    const logo = typeof merged.logoUrl === 'string' && merged.logoUrl.length <= 400_000 ? merged.logoUrl : defaultSettings.logoUrl;
    return {
        ...merged,
        companyName: text(merged.companyName, SETTINGS_TEXT_LIMITS.companyName) || defaultSettings.companyName,
        companySuffix: text(merged.companySuffix, SETTINGS_TEXT_LIMITS.companySuffix),
        branchName: text(merged.branchName, SETTINGS_TEXT_LIMITS.branchName) || defaultSettings.branchName,
        branchAddress: text(merged.branchAddress, SETTINGS_TEXT_LIMITS.branchAddress),
        shopPhone: text(merged.shopPhone, SETTINGS_TEXT_LIMITS.shopPhone),
        printerName: text(merged.printerName, SETTINGS_TEXT_LIMITS.printerName),
        logoUrl: logo,
        lowStockThreshold: Number.isFinite(threshold) ? Math.min(1000, Math.max(1, threshold)) : defaultSettings.lowStockThreshold,
        blockSaleWithoutStock: merged.blockSaleWithoutStock !== false,
    };
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [settings, setSettings] = useState<Settings>(() => {
        const saved = localStorage.getItem(SETTINGS_KEY);
        if (saved) {
            try {
                return normalizeSettings(JSON.parse(saved));
            } catch (e) {
                console.error('Failed to parse settings', e);
            }
        }
        return defaultSettings;
    });

    useEffect(() => {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    }, [settings]);

    useEffect(() => {
        const handleStorage = (e: StorageEvent | CustomEvent) => {
            const key = 'key' in e ? e.key : e.detail?.key;
            if (key === SETTINGS_KEY) {
                const saved = localStorage.getItem(SETTINGS_KEY);
                if (saved) {
                    try {
                        const parsed = JSON.parse(saved);
                        setSettings(prev => normalizeSettings({ ...prev, ...parsed }));
                    } catch (err) {
                        console.error('Failed to sync settings from storage', err);
                    }
                }
            }
        };
        window.addEventListener('storage', handleStorage as EventListener);
        window.addEventListener('local-storage', handleStorage as EventListener);
        return () => {
            window.removeEventListener('storage', handleStorage as EventListener);
            window.removeEventListener('local-storage', handleStorage as EventListener);
        };
    }, []);

    const updateSettings = (newSettings: Partial<Settings>) => {
        setSettings((prev) => normalizeSettings({ ...prev, ...newSettings }));
    };

    return (
        <SettingsContext.Provider value={{ settings, updateSettings }}>
            {children}
        </SettingsContext.Provider>
    );
};

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error('useSettings must be used within a SettingsProvider');
    }
    return context;
};

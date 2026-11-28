import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { STORAGE_KEYS } from '@/config/storageKeys';
import { DEFAULT_TRANSFER_SETTINGS, normalizeTransferSettings, type TransferSettings } from '@/domain/transferCommission';

export function loadTransferSettings(): TransferSettings {
    const raw = getStorageItem<unknown>(STORAGE_KEYS.TRANSFER_SETTINGS, DEFAULT_TRANSFER_SETTINGS);
    const settings = normalizeTransferSettings(raw);
    return settings.providers.length ? settings : DEFAULT_TRANSFER_SETTINGS;
}

export function saveTransferSettings(settings: TransferSettings): TransferSettings {
    const normalized = normalizeTransferSettings(settings);
    setStorageItem(STORAGE_KEYS.TRANSFER_SETTINGS, normalized);
    return normalized;
}

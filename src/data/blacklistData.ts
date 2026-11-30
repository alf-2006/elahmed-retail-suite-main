// ============================================================
// Blacklist Data Layer - IMEI & Device Blacklist
// ============================================================

import { STORAGE_KEYS } from '@/config';
import { getStorageItem, setStorageItem } from '@/lib/localStorageHelper';
import { callElectronSync, emitDataChange, hasElectronIpc, readElectronSync } from '@/lib/electronDataBridge';
import { getMobiles } from '@/data/mobilesData';
import { normalizeBlacklistText } from '@/domain/blacklistEntry';

const KEY = STORAGE_KEYS.BLACKLIST;

export type BlacklistReason = 'stolen' | 'lost' | 'fraud' | 'other';

export interface BlacklistedDevice {
  id: string;
  imei: string;
  deviceName: string;
  ownerName?: string;
  ownerPhone?: string;
  reason: BlacklistReason;
  reportedDate: string;
  status: 'active' | 'resolved';
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface BlacklistRow {
  id: string;
  imei?: string | null;
  deviceName?: string | null;
  ownerName?: string | null;
  ownerPhone?: string | null;
  reason?: string | null;
  reportedDate?: string | null;
  status?: string | null;
  notes?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  name?: string | null;
  phone?: string | null;
  nationalId?: string | null;
  addedBy?: string | null;
}

export const REASON_LABELS: Record<BlacklistReason, string> = {
  stolen: 'مسروق',
  lost: 'مفقود',
  fraud: 'احتيال',
  other: 'أخرى',
};

function normalizeReason(value: unknown): BlacklistReason {
  return value === 'stolen' || value === 'lost' || value === 'fraud' ? value : 'other';
}

function normalizeStatus(value: unknown): BlacklistedDevice['status'] {
  return value === 'resolved' ? 'resolved' : 'active';
}

function normalizeEntry(row: Partial<BlacklistRow>): BlacklistedDevice {
  const now = new Date().toISOString();
  return normalizeBlacklistText({
    id: String(row.id ?? crypto.randomUUID()),
    imei: normalizeImei(String(row.imei ?? row.nationalId ?? '')),
    deviceName: String(row.deviceName ?? row.name ?? '').trim(),
    ownerName: row.ownerName ? String(row.ownerName) : undefined,
    ownerPhone: row.ownerPhone ? String(row.ownerPhone) : row.phone ? String(row.phone) : undefined,
    reason: normalizeReason(row.reason),
    reportedDate: String(row.reportedDate ?? (row.createdAt || now).slice(0, 10)),
    status: normalizeStatus(row.status),
    notes: row.notes ? String(row.notes) : undefined,
    createdBy: String(row.createdBy ?? row.addedBy ?? 'system'),
    createdAt: String(row.createdAt ?? now),
    updatedAt: String(row.updatedAt ?? row.createdAt ?? now),
  });
}

function toBlacklistRow(entry: BlacklistedDevice): BlacklistRow {
  return {
    id: entry.id,
    imei: entry.imei,
    deviceName: entry.deviceName,
    ownerName: entry.ownerName ?? null,
    ownerPhone: entry.ownerPhone ?? null,
    reason: entry.reason,
    reportedDate: entry.reportedDate,
    status: entry.status,
    notes: entry.notes ?? null,
    createdBy: entry.createdBy,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

function loadLocalBlacklist(): BlacklistedDevice[] {
  const saved = getStorageItem<BlacklistedDevice[]>(KEY, []);
  return (Array.isArray(saved) ? saved : []).map(normalizeEntry);
}

function persistElectronBlacklist(entries: BlacklistedDevice[]): void {
  const existing = new Map(getBlacklist().map((entry) => [entry.id, entry]));
  const nextIds = new Set(entries.map((entry) => entry.id));

  for (const entry of entries.map(normalizeEntry)) {
    const payload = toBlacklistRow(entry);
    if (existing.has(entry.id)) {
      callElectronSync('db-sync:blacklist:update', entry.id, payload);
    } else {
      callElectronSync('db-sync:blacklist:add', payload);
    }
  }

  for (const id of existing.keys()) {
    if (!nextIds.has(id)) {
      callElectronSync('db-sync:blacklist:delete', id);
    }
  }

  emitDataChange(KEY);
}

export function getBlacklist(): BlacklistedDevice[] {
  if (hasElectronIpc()) {
    const rows = readElectronSync<BlacklistRow[]>('db-sync:blacklist:get', []);
    return rows.map(normalizeEntry);
  }

  return loadLocalBlacklist();
}

export function saveBlacklist(list: BlacklistedDevice[]): void {
  const normalized = list.map(normalizeEntry);

  if (hasElectronIpc()) {
    persistElectronBlacklist(normalized);
    return;
  }

  setStorageItem(KEY, normalized);
}

export function addToBlacklist(data: Omit<BlacklistedDevice, 'id' | 'createdAt' | 'updatedAt'>): BlacklistedDevice {
  const entry = normalizeEntry({
    ...data,
    id: crypto.randomUUID(),
    imei: normalizeImei(data.imei),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  if (hasElectronIpc()) {
    const saved = callElectronSync<BlacklistRow>('db-sync:blacklist:add', toBlacklistRow(entry));
    emitDataChange(KEY);
    return normalizeEntry(saved ?? entry);
  }

  saveBlacklist([...loadLocalBlacklist(), entry]);
  return entry;
}

export function updateBlacklistEntry(id: string, data: Partial<BlacklistedDevice>): void {
  if (hasElectronIpc()) {
    callElectronSync('db-sync:blacklist:update', id, {
      ...data,
      imei: data.imei ? normalizeImei(data.imei) : undefined,
      updatedAt: new Date().toISOString(),
    });
    emitDataChange(KEY);
    return;
  }

  const updated = loadLocalBlacklist().map((entry) =>
    entry.id === id ? normalizeEntry({ ...entry, ...data, updatedAt: new Date().toISOString() }) : entry,
  );
  setStorageItem(KEY, updated);
}

export function removeFromBlacklist(id: string): void {
  if (hasElectronIpc()) {
    callElectronSync('db-sync:blacklist:delete', id);
    emitDataChange(KEY);
    return;
  }

  setStorageItem(KEY, loadLocalBlacklist().filter((entry) => entry.id !== id));
}

export function checkIMEI(imei: string): BlacklistedDevice | null {
  const clean = normalizeImei(imei);
  if (!clean) return null;
  return getBlacklist().find((entry) => entry.imei === clean && entry.status === 'active') ?? null;
}

/**
 * فحص منتج (موبايل/جهاز/كمبيوتر) ضد القائمة السوداء قبل بيعه.
 * المنتجات المولدة من المخزون لا تحمل رقم IMEI، فنقرأ السيريال وIMEI
 * من سجل المخزون الأصلي بالإضافة للباركود نفسه.
 */
export function findBlacklistedProduct(product: {
  id: string;
  barcode?: string;
  source?: string;
}): BlacklistedDevice | null {
  const candidates = new Set<string>();
  const add = (value?: string | null) => {
    const clean = normalizeImei(value ?? '');
    if (clean) candidates.add(clean);
  };

  add(product.barcode);

  try {
    if (product.source === 'mobile') {
      const mobile = getMobiles().find((item) => item.id === product.id);
      if (mobile) {
        add(mobile.serialNumber);
        add(mobile.imei2);
        add(mobile.barcode);
      }
    }
  } catch {
    // بيانات المخزون غير متاحة — نكتفي بالباركود
  }

  for (const candidate of candidates) {
    const hit = checkIMEI(candidate);
    if (hit) return hit;
  }
  return null;
}

/** يطبع رقم IMEI: يزيل المسافات والشرطات ويحول الأرقام العربية. */
export function normalizeImei(raw: string): string {
  return String(raw ?? '')
    .replace(/[\s\-_]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** IMEI مقبول = 14 أو 15 رقم (15 هو الطول القياسي). */
export function isValidImei(raw: string): boolean {
  const clean = normalizeImei(raw);
  return /^\d{14,15}$/.test(clean);
}

/** هل الرقم مسجل بالفعل (سجل نشط أو تم حله)؟ */
export function findBlacklistByImei(imei: string): BlacklistedDevice | null {
  const clean = normalizeImei(imei);
  if (!clean) return null;
  return getBlacklist().find((entry) => normalizeImei(entry.imei) === clean) ?? null;
}

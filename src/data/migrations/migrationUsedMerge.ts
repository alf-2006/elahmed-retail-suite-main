// ============================================================
// Used Migration — دمج الأجهزة المستعملة في القوائم الرئيسية
// ============================================================

import { getUsedDevices } from '@/data/usedDevicesData';
import { getMobiles, saveMobiles } from '@/data/mobilesData';
import { getComputers, saveComputers } from '@/data/computersData';
import { getDevices, saveDevices } from '@/data/devicesData';
import { getBatches, saveBatches } from '@/data/batchesData';
import { getCategoriesBySection, addCategory, type DynamicCategory } from '@/data/categoriesData';
import { MobileItem, ComputerItem, DeviceItem } from '@/domain/types';
import { STORAGE_KEYS } from '@/config';

let usedMergeRunning = false;

function dedupeById<T extends { id: string }>(items: T[]): T[] {
    const seen = new Set<string>();
    return items.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
    });
}

export function migrateUsedMerge() {
    const MIGRATION_KEY = STORAGE_KEYS.MIGRATION_USED_MERGE_DONE;

    // Guard against two concurrent mounts (React StrictMode) merging the same
    // device twice, which used to leave duplicate rows with the same id.
    if (usedMergeRunning) return;
    usedMergeRunning = true;

    try {
        const alreadyMigrated = localStorage.getItem(MIGRATION_KEY);
        const used = getUsedDevices();

        // Even if we already marked it, if there are some somehow, clean them.
        if (alreadyMigrated && used.length === 0) return;
        if (used.length === 0) {
            localStorage.setItem(MIGRATION_KEY, 'true');
            return;
        }

        // Mark first so a second runner cannot merge in parallel.
        localStorage.setItem(MIGRATION_KEY, 'true');

        const mobiles = dedupeById(getMobiles());
        const computers = dedupeById(getComputers());
        const devices = dedupeById(getDevices());
        const batches = getBatches();

        const mCats = getCategoriesBySection('mobile');
        const cCats = getCategoriesBySection('computer');
        const dCats = getCategoriesBySection('device');

        const getFallbackCat = (section: 'mobile' | 'computer' | 'device', type: 'device', cats: DynamicCategory[], name: string) => {
            const ext = cats.find(c => c.name === name);
            if (ext) return ext.id;
            const newCat = addCategory({ name, section, type });
            cats.push(newCat);
            return newCat.id;
        };

        const mobileIds = new Set(mobiles.map((item) => item.id));
        const computerIds = new Set(computers.map((item) => item.id));
        const deviceIds = new Set(devices.map((item) => item.id));

        for (const u of used) {
            // Determine map type
            if (u.deviceType === 'mobile' || u.deviceType === 'tablet') {
                if (mobileIds.has(u.id)) continue;
                const catId = getFallbackCat('mobile', 'device', mCats, 'أجهزة مستعملة (مرحلة)');
                const mobileMap: MobileItem = {
                    id: u.id,
                    name: u.name,
                    deviceType: u.deviceType as MobileItem['deviceType'],
                    condition: 'used',
                    category: catId,
                    quantity: 1, // used device quantity in old system usually implicitly meant 1, or it could be derived
                    storage: u.storage || '',
                    ram: u.ram || '',
                    color: u.color || '',
                    supplier: '',
                    oldCostPrice: u.purchasePrice,
                    newCostPrice: u.purchasePrice,
                    salePrice: u.salePrice,
                    serialNumber: u.serialNumber || '',
                    notes: (u as { notes?: string }).notes || '',
                    description: u.description || '',
                    image: u.image,
                    createdAt: u.createdAt,
                    updatedAt: u.updatedAt
                };
                mobiles.push(mobileMap);
                mobileIds.add(u.id);

                // Update batches
                for (const b of batches) {
                    if (b.productId === u.id && b.inventoryType === 'used_device') {
                        b.inventoryType = 'mobile';
                    }
                }
            } else if (u.deviceType === 'computer' || u.deviceType === 'laptop') {
                if (computerIds.has(u.id)) continue;
                const catId = getFallbackCat('computer', 'device', cCats, 'كمبيوتر مستعمل (مرحلة)');
                const compMap: ComputerItem = {
                    id: u.id,
                    name: u.name,
                    model: u.model || '',
                    deviceType: u.deviceType as ComputerItem['deviceType'],
                    condition: 'used',
                    category: catId,
                    quantity: 1,
                    processor: u.ram || '', // approximate
                    color: u.color || '',
                    oldCostPrice: u.purchasePrice,
                    newCostPrice: u.purchasePrice,
                    salePrice: u.salePrice,
                    notes: (u as { notes?: string }).notes || '',
                    description: u.description || '',
                    image: u.image,
                    createdAt: u.createdAt,
                    updatedAt: u.updatedAt
                };
                computers.push(compMap);
                computerIds.add(u.id);

                for (const b of batches) {
                    if (b.productId === u.id && b.inventoryType === 'used_device') {
                        b.inventoryType = 'computer';
                    }
                }
            } else {
                if (deviceIds.has(u.id)) continue;
                // other => DeviceItem
                const catId = getFallbackCat('device', 'device', dCats, 'أجهزة عامة مستعملة');
                const devMap: DeviceItem = {
                    id: u.id,
                    name: u.name,
                    model: u.model || '',
                    condition: 'used',
                    category: catId,
                    quantity: 1,
                    color: u.color || '',
                    oldCostPrice: u.purchasePrice,
                    newCostPrice: u.purchasePrice,
                    salePrice: u.salePrice,
                    notes: (u as { notes?: string }).notes || '',
                    description: u.description || '',
                    image: u.image,
                    createdAt: u.createdAt,
                    updatedAt: u.updatedAt
                };
                devices.push(devMap);
                deviceIds.add(u.id);

                for (const b of batches) {
                    if (b.productId === u.id && b.inventoryType === 'used_device') {
                        b.inventoryType = 'device';
                    }
                }
            }
        }

        saveMobiles(dedupeById(mobiles));
        saveComputers(dedupeById(computers));
        saveDevices(dedupeById(devices));
        saveBatches(batches);

        // Remove old used devices storage to clean up
        localStorage.removeItem(STORAGE_KEYS.USED_DEVICES);
        console.log('[Used Merge Migration] Successfully merged legacy used devices.');

    } catch (err) {
        console.error('[Used Merge Migration] Failed to merge items:', err);
    } finally {
        usedMergeRunning = false;
    }
}

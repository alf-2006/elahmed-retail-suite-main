// ============================================================
// Machine ID adapter — infrastructure side of the identity port
// Keeps the browser storage details out of src/domain/.
// ============================================================
import { STORAGE_KEYS } from '@/config';
import { setMachineIdProvider } from '@/domain/machineIdentity';

let cachedMachineId: string | null = null;

export function getMachineId(): string {
  if (!cachedMachineId) {
    try {
      cachedMachineId = localStorage.getItem(STORAGE_KEYS.MACHINE_ID);
    } catch {
      cachedMachineId = null;
    }
    if (!cachedMachineId) {
      cachedMachineId = crypto.randomUUID();
      try {
        localStorage.setItem(STORAGE_KEYS.MACHINE_ID, cachedMachineId);
      } catch {
        // استمرار بدون حفظ - لن نستخدم ID ثابتاً في كل مرة
      }
    }
  }
  return cachedMachineId;
}

// Register at import time so domain audit helpers resolve the real id.
setMachineIdProvider(getMachineId);

import { STORAGE_KEYS } from '@/config';

/** Synthetic ordinary trial only. No activation key and no production storage. */
export function seedOrdinaryTrial(now: Date = new Date()): void {
  const at = now.toISOString();
  localStorage.setItem(STORAGE_KEYS.LICENSE, JSON.stringify({ trialStartedAt: at, lastSeenAt: at }));
}

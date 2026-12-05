// A durable undo journal: readers see the complete old snapshot until the
// journal is removed (the commit point). Never discard a failed recovery.
export const PURCHASE_RETURN_JOURNAL = 'gx_purchase_return_pending_v1';
export const PURCHASE_RETURN_LOCK = 'gx-purchase-return-commit';
type Journal = { version: 1; before: Array<[string, string | null]> };
function readJournal(): Journal | null {
  const raw = localStorage.getItem(PURCHASE_RETURN_JOURNAL);
  if (!raw) return null;
  const journal = JSON.parse(raw) as Journal;
  if (journal.version !== 1 || !Array.isArray(journal.before)) throw new Error('سجل استرجاع مرتجع الشراء غير صالح — يلزم مراجعة البيانات');
  return journal;
}
export function purchaseReturnStorageRaw(key: string): string | null {
  const previous = readJournal()?.before.find(([entry]) => entry === key);
  return previous ? previous[1] : localStorage.getItem(key);
}
/** Enumerate the logical snapshot, including keys temporarily removed by a failed rollback. */
export function purchaseReturnStorageKeys(): string[] {
  const keys = new Set(Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key): key is string => key !== null));
  for (const [key] of readJournal()?.before ?? []) keys.add(key);
  return [...keys].filter(key => key !== PURCHASE_RETURN_JOURNAL && purchaseReturnStorageRaw(key) !== null);
}
export function recoverPurchaseReturnStorage(): void {
  const journal = readJournal();
  if (!journal) return;
  // Free the partially-written new values first to make room for old values.
  for (const [key] of journal.before) localStorage.removeItem(key);
  for (const [key, raw] of journal.before) if (raw !== null) localStorage.setItem(key, raw);
  localStorage.removeItem(PURCHASE_RETURN_JOURNAL);
}
export function commitPurchaseReturnStorage(entries: Array<[string, unknown]>): void {
  recoverPurchaseReturnStorage();
  const serialized = entries.map(([key, value]) => [key, JSON.stringify(value)] as [string, string]);
  const journal: Journal = { version: 1, before: serialized.map(([key]) => [key, localStorage.getItem(key)]) };
  // Failure here leaves every business key untouched.
  localStorage.setItem(PURCHASE_RETURN_JOURNAL, JSON.stringify(journal));
  try {
    for (const [key, raw] of serialized) localStorage.setItem(key, raw);
    localStorage.removeItem(PURCHASE_RETURN_JOURNAL);
  } catch (error) {
    try { recoverPurchaseReturnStorage(); } catch {
      throw new Error('تعذر استرجاع مرتجع الشراء؛ البيانات السابقة محفوظة في سجل الاسترجاع. أعد المحاولة بعد توفير مساحة التخزين.');
    }
    throw error;
  }
}
export async function withPurchaseReturnLock<T>(work: () => T): Promise<T> {
  // A process-local mutex or expiring localStorage lease cannot exclude another
  // tab reliably. Unsupported browsers fail closed instead of corrupting data.
  if (!navigator.locks?.request) throw new Error('مرتجع الشراء يحتاج متصفحًا يدعم قفل التخزين الآمن (Web Locks)');
  return navigator.locks.request(PURCHASE_RETURN_LOCK, { mode: 'exclusive' }, () => {
    recoverPurchaseReturnStorage();
    return work(); // synchronous: no external await between snapshot and commit
  });
}

// The journal's removal is the cross-tab commit notification. Any cache that
// read the before-image during the physical writes must be invalidated again.
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === PURCHASE_RETURN_JOURNAL) {
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    window.dispatchEvent(new CustomEvent('local-storage', { detail: { key: null } }));
  }
});

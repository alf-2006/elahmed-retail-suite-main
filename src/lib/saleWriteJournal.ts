// Browser write-ahead recovery, not a replacement for the POS lock (#246).
export const SALE_RECOVERY_KEY = 'gx_sale_recovery_v1';
export const SALE_DRAFT_KEYS = new Set(['gx_current_cart', 'gx_invoice_discount']);
interface Entry { before: string | null; previous: string | null; after: string | null }
interface Journal { id: string; keys: string[]; startedAt: number; entries: Record<string, Entry> }
let active: { journal: Journal; expected: Map<string, string | null> } | null = null;

function sameJournal(raw: string | null, journal: Journal): boolean {
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<Journal>;
    return parsed.id === journal.id && JSON.stringify(parsed.entries) === JSON.stringify(journal.entries);
  } catch { return false; }
}

function protectsKey(raw: string | null, key: string): boolean {
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as Partial<Journal>;
    return Array.isArray(parsed.keys) && parsed.keys.includes(key);
  } catch { return false; }
}

export async function beginSaleWrites(keys: readonly string[]): Promise<void> {
  if (active) {
    throw new Error('توجد عملية بيع تحتاج مراجعة أو ما زالت جارية. أوقف إعادة المحاولة وراجع البيانات قبل البيع.');
  }
  // Web Locks must serialize this path, but acceptance evidence showed two
  // callbacks acquiring together. Wait for a fresh owner to finish; stale
  // recovery still fails closed and is never deleted by another tab.
  const waitUntil = Date.now() + 8_000;
  while (true) {
    const raw = localStorage.getItem(SALE_RECOVERY_KEY);
    if (raw !== null) {
      let startedAt = 0;
      try { startedAt = Number((JSON.parse(raw) as Partial<Journal>).startedAt) || 0; } catch { /* fail below */ }
      if (!startedAt || Date.now() - startedAt > 15_000 || Date.now() >= waitUntil) {
        throw new Error('توجد عملية بيع تحتاج مراجعة أو ما زالت جارية. أوقف إعادة المحاولة وراجع البيانات قبل البيع.');
      }
      await new Promise<void>(resolve => setTimeout(resolve, 25));
      continue;
    }
    const expected = new Map(keys.map(key => [key, localStorage.getItem(key)]));
    const journal: Journal = { id: crypto.randomUUID(), keys: [...keys], startedAt: Date.now(), entries: {} };
    const serialized = JSON.stringify(journal);
    localStorage.setItem(SALE_RECOVERY_KEY, serialized);
    // localStorage has no compare-and-swap. A second callback can overwrite
    // our reservation between the empty read and setItem; only the callback
    // that still reads its exact journal back owns the transaction.
    if (localStorage.getItem(SALE_RECOVERY_KEY) === serialized) {
      active = { journal, expected };
      return;
    }
    if (Date.now() >= waitUntil) {
      throw new Error('توجد عملية بيع تحتاج مراجعة أو ما زالت جارية. أوقف إعادة المحاولة وراجع البيانات قبل البيع.');
    }
    await new Promise<void>(resolve => setTimeout(resolve, 25));
  }
}

/** All browser POS writes must use this function; unrelated keys are unchanged. */
export function writeSaleStorage(key: string, value: string): void {
  if (!active || !active.expected.has(key)) {
    // A React persistence effect in another tab must not overwrite a draft
    // owned by the active checkout transaction.
    const recovery = localStorage.getItem(SALE_RECOVERY_KEY);
    if (recovery && (SALE_DRAFT_KEYS.has(key) || protectsKey(recovery, key))) return;
    localStorage.setItem(key, value);
    return;
  }
  const { journal, expected } = active;
  if (!sameJournal(localStorage.getItem(SALE_RECOVERY_KEY), journal) ||
      localStorage.getItem(key) !== expected.get(key)) {
    throw new Error(`تغيرت بيانات ${key} بواسطة عملية أخرى؛ لم نستبدلها. يلزم مراجعة البيع.`);
  }
  const before = journal.entries[key] ? journal.entries[key].before : expected.get(key) ?? null;
  const next: Journal = { id: journal.id, keys: journal.keys, startedAt: journal.startedAt, entries: { ...journal.entries, [key]: { before, previous: expected.get(key) ?? null, after: value } } };
  localStorage.setItem(SALE_RECOVERY_KEY, JSON.stringify(next));
  active.journal = next;
  localStorage.setItem(key, value);
  expected.set(key, value);
}

/** Remove a sale-owned key while recording the removal in the active journal. */
export function removeSaleStorage(key: string): void {
  if (!active || !active.expected.has(key)) {
    const recovery = localStorage.getItem(SALE_RECOVERY_KEY);
    if (recovery && (SALE_DRAFT_KEYS.has(key) || protectsKey(recovery, key))) return;
    localStorage.removeItem(key);
    return;
  }
  const { journal, expected } = active;
  if (!sameJournal(localStorage.getItem(SALE_RECOVERY_KEY), journal) ||
      localStorage.getItem(key) !== expected.get(key)) {
    throw new Error(`تغيرت بيانات ${key} بواسطة عملية أخرى؛ لم نحذفها. يلزم مراجعة البيع.`);
  }
  const before = journal.entries[key] ? journal.entries[key].before : expected.get(key) ?? null;
  const next: Journal = {
    id: journal.id,
    keys: journal.keys,
    startedAt: journal.startedAt,
    entries: { ...journal.entries, [key]: { before, previous: expected.get(key) ?? null, after: null } },
  };
  localStorage.setItem(SALE_RECOVERY_KEY, JSON.stringify(next));
  active.journal = next;
  localStorage.removeItem(key);
  expected.set(key, null);
}

export function finishSaleWrites(): void {
  if (!active) return;
  const raw = localStorage.getItem(SALE_RECOVERY_KEY);
  if (!sameJournal(raw, active.journal)) {
    // The journal may have been serialized by another same-owner operation;
    // the transaction id is the ownership boundary. A different id remains a
    // hard failure and must not be silently removed.
    try {
      const parsed = raw ? JSON.parse(raw) as Partial<Journal> : null;
      if (parsed?.id !== active.journal.id) throw new Error('different owner');
    } catch {
      throw new Error('تغير سجل تعافي البيع؛ أوقف إعادة المحاولة.');
    }
  }
  localStorage.removeItem(SALE_RECOVERY_KEY);
  active = null;
}

export function rollbackSaleWrites(): string[] {
  if (!active) return [];
  const { journal } = active;
  const failures: string[] = [];
  if (!sameJournal(localStorage.getItem(SALE_RECOVERY_KEY), journal)) {
    active = null;
    return ['سجل التعافي تغير؛ لم نستعد أي قائمة'];
  }
  for (const [key, entry] of Object.entries(journal.entries).reverse()) {
    try {
      const current = localStorage.getItem(key);
      if (current === entry.before) continue;
      if (current !== entry.after && current !== entry.previous) {
        failures.push(`${key}: تغير بواسطة عملية أخرى؛ احتفظنا به`);
        continue;
      }
      if (entry.before === null) localStorage.removeItem(key);
      else localStorage.setItem(key, entry.before);
    } catch {
      failures.push(`${key}: تعذرت الاستعادة؛ احتفظنا بالقيمة الحالية`);
    }
  }
  if (failures.length === 0) {
    try { localStorage.removeItem(SALE_RECOVERY_KEY); } catch { failures.push('تعذر إغلاق سجل التعافي'); }
  }
  if (failures.length > 0) {
    // An incomplete rollback is no longer an active owner that another tab
    // should wait behind. Keep the journal as evidence, but make retries fail
    // closed immediately instead of treating uncertain state as a fresh sale.
    try {
      localStorage.setItem(SALE_RECOVERY_KEY, JSON.stringify({ ...journal, startedAt: 0 }));
    } catch { /* preserve the existing journal if storage is still unavailable */ }
  }
  active = null;
  return failures;
}

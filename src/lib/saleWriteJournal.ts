// Browser write-ahead recovery, not a replacement for the POS lock (#246).
export const SALE_RECOVERY_KEY = 'gx_sale_recovery_v1';
interface Entry { before: string | null; previous: string | null; after: string }
interface Journal { id: string; entries: Record<string, Entry> }
let active: { journal: Journal; expected: Map<string, string | null> } | null = null;

export function beginSaleWrites(keys: readonly string[]): void {
  if (active || localStorage.getItem(SALE_RECOVERY_KEY) !== null) {
    throw new Error('توجد عملية بيع تحتاج مراجعة أو ما زالت جارية. أوقف إعادة المحاولة وراجع البيانات قبل البيع.');
  }
  const expected = new Map(keys.map(key => [key, localStorage.getItem(key)]));
  const journal: Journal = { id: crypto.randomUUID(), entries: {} };
  // If even this reservation fails, no business data has been touched.
  localStorage.setItem(SALE_RECOVERY_KEY, JSON.stringify(journal));
  active = { journal, expected };
}

/** All browser POS writes must use this function; unrelated keys are unchanged. */
export function writeSaleStorage(key: string, value: string): void {
  if (!active || !active.expected.has(key)) {
    localStorage.setItem(key, value);
    return;
  }
  const { journal, expected } = active;
  if (localStorage.getItem(SALE_RECOVERY_KEY) !== JSON.stringify(journal) ||
      localStorage.getItem(key) !== expected.get(key)) {
    throw new Error(`تغيرت بيانات ${key} بواسطة عملية أخرى؛ لم نستبدلها. يلزم مراجعة البيع.`);
  }
  const before = journal.entries[key] ? journal.entries[key].before : expected.get(key) ?? null;
  const next: Journal = { id: journal.id, entries: { ...journal.entries, [key]: { before, previous: expected.get(key) ?? null, after: value } } };
  // Persist intent before the actual write. A failed write leaves the old value
  // intact; interrupted operations retain enough evidence and block retry.
  localStorage.setItem(SALE_RECOVERY_KEY, JSON.stringify(next));
  active.journal = next;
  localStorage.setItem(key, value);
  expected.set(key, value);
}

export function finishSaleWrites(): void {
  if (!active) return;
  if (localStorage.getItem(SALE_RECOVERY_KEY) !== JSON.stringify(active.journal)) {
    throw new Error('تغير سجل تعافي البيع؛ أوقف إعادة المحاولة.');
  }
  localStorage.removeItem(SALE_RECOVERY_KEY);
  active = null;
}

export function rollbackSaleWrites(): string[] {
  if (!active) return [];
  const { journal } = active;
  const failures: string[] = [];
  if (localStorage.getItem(SALE_RECOVERY_KEY) !== JSON.stringify(journal)) {
    active = null;
    return ['سجل التعافي تغير؛ لم نستعد أي قائمة'];
  }
  for (const [key, entry] of Object.entries(journal.entries).reverse()) {
    try {
      const current = localStorage.getItem(key);
      if (current === entry.before) continue; // the planned write failed
      if (current !== entry.after && current !== entry.previous) {
        failures.push(`${key}: تغير بواسطة عملية أخرى؛ احتفظنا به`);
        continue;
      }
      // Never remove a current list to free quota: setItem is atomic per key.
      if (entry.before === null) localStorage.removeItem(key);
      else localStorage.setItem(key, entry.before);
    } catch {
      failures.push(`${key}: تعذرت الاستعادة؛ احتفظنا بالقيمة الحالية`);
    }
  }
  if (failures.length === 0) {
    try { localStorage.removeItem(SALE_RECOVERY_KEY); } catch { failures.push('تعذر إغلاق سجل التعافي'); }
  }
  active = null;
  return failures;
}

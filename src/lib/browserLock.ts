// ============================================================
// ELAHMED RETAIL OS — Browser lock for cross-tab critical sections
//
// Web Locks is the browser primitive for serializing work across
// independent same-origin tabs. It is deliberately not emulated with
// localStorage: localStorage read/write/verify is still racy between tabs.
// This is serialization among POS checkout participants, not a database
// transaction: imports, stocktake, repairs, or other non-POS writers that do
// not join this lock can still race with localStorage state.
// ============================================================

export const POS_CHECKOUT_LOCK = 'elahmed:pos-checkout';

export class BrowserLockUnavailableError extends Error {
  constructor() {
    super('لا يمكن تأمين عملية البيع في هذا المتصفح — حدّث المتصفح أو استخدم نسخة سطح المكتب');
    this.name = 'BrowserLockUnavailableError';
  }
}

/**
 * Run a critical browser operation under an exclusive same-origin lock.
 *
 * Web Locks queues independent tabs instead of timing out and executing
 * without protection. If the API is unavailable, fail closed: an operation
 * that changes sales, stock, audit, and wallet state must not proceed.
 */
export async function withBrowserLock<T>(
  name: string,
  fn: () => Promise<T>,
): Promise<T> {
  const lockManager = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!lockManager || typeof lockManager.request !== 'function') {
    throw new BrowserLockUnavailableError();
  }

  return lockManager.request(name, { mode: 'exclusive' }, async (lock) => {
    if (!lock) {
      throw new BrowserLockUnavailableError();
    }
    return fn();
  });
}

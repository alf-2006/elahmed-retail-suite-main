// ============================================================
// Error helpers
// `catch` variables are `unknown` under strict mode; these helpers
// narrow them without falling back to `any`.
// ============================================================

/** Extract a human-readable message from an unknown thrown value. */
export function getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string') return error;
    try {
        return JSON.stringify(error);
    } catch {
        return String(error);
    }
}

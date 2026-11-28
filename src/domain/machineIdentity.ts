// ============================================================
// Machine identity port
// The domain only needs a stable identifier for audit entries.
// Infrastructure registers the real provider at app startup
// (see src/data/machineId.ts), so business logic never touches
// localStorage or window directly.
// ============================================================

export type MachineIdProvider = () => string;

let provider: MachineIdProvider | null = null;

/** Infrastructure hook: register how the current machine is identified. */
export function setMachineIdProvider(next: MachineIdProvider | null): void {
  provider = next;
}

/** Returns the registered machine id, or 'unknown' in pure/test contexts. */
export function currentMachineId(): string {
  try {
    return provider?.() || 'unknown';
  } catch {
    return 'unknown';
  }
}

import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  handlers: new Map<string, (event: Record<string, unknown>, ...args: unknown[]) => unknown>(),
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: Record<string, unknown>, ...args: unknown[]) => unknown) => state.handlers.set(channel, handler),
  },
}));

const { registerIpcHandle, toStructuredCloneSafe } = await import('../../../electron/ipcSerialization');

function assertPlain(value: unknown): void {
  if (value === null || value === undefined || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    expect(Object.getPrototypeOf(value)).toBe(Array.prototype);
    value.forEach(assertPlain);
    return;
  }
  expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
  Object.values(value).forEach(assertPlain);
}

describe('central IPC structured-clone normalization', () => {
  it('normalizes raw SQLite-like rows and nested arrays at ipcMain.handle boundary', async () => {
    const rawRow = Object.create(null) as Record<string, unknown>;
    rawRow.id = 'row-1';
    rawRow.nested = Object.assign(Object.create(null), { remainingQty: 0 });
    registerIpcHandle('test:rows', () => [rawRow, Object.assign(Object.create(null), { id: 'row-2' })]);

    const handler = state.handlers.get('test:rows');
    expect(handler).toBeDefined();
    const result = await handler!({});

    const cloned = structuredClone(result);
    assertPlain(cloned);
    expect(cloned).toEqual([
      { id: 'row-1', nested: { remainingQty: 0 } },
      { id: 'row-2' },
    ]);
    expect(toStructuredCloneSafe(rawRow)).not.toBe(rawRow);
  });
});

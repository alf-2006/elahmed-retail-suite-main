import { ipcMain } from 'electron';

/** Convert SQLite rows and nested collections to ordinary structured-clone-safe values. */
export function toStructuredCloneSafe<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (value instanceof Date || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return value;
  if (Array.isArray(value)) return value.map((entry) => toStructuredCloneSafe(entry)) as T;
  const plain = Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, toStructuredCloneSafe(entry)]));
  // Electron's synchronous IPC/contextBridge boundary is stricter than Node's
  // structuredClone for SQLite row objects. A JSON round-trip guarantees that
  // no driver prototype/accessor survives the final IPC handoff.
  return JSON.parse(JSON.stringify(plain)) as T;
}

type IpcHandleListener = Parameters<typeof ipcMain.handle>[1];

export function registerIpcHandle(channel: string, handler: IpcHandleListener): void {
  ipcMain.handle(channel, async (event, ...args) => {
    const result = await handler(event, ...args);
    if (result === undefined) throw new Error(`${channel} handler returned undefined`);
    return toStructuredCloneSafe(result);
  });
}

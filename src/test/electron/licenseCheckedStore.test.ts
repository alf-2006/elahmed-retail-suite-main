import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

type Event = { returnValue?: unknown };
function checkedRead(db: unknown, key = 'gx_license') {
  // Execute only the production registration block with a synthetic DB stub.
  // No app startup, real stores, credentials or license keys are involved.
  const source = readFileSync(resolve(process.cwd(), 'electron/main.ts'), 'utf8');
  const block = source.match(/ipcMain\.on\('store-get-checked',[\s\S]*?\n\}\);/)?.[0];
  expect(block).toBeTruthy();
  let callback: ((event: Event, key: string) => void) | undefined;
  const js = ts.transpileModule(block!, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
  runInNewContext(js, { db, ipcMain: { on: (_channel: string, handler: typeof callback) => { callback = handler; } }, console: { error: vi.fn() } });
  const event: Event = {};
  callback!(event, key);
  return event.returnValue;
}
describe('F17 production Electron checked-read contract', () => {
  it('reports unavailable DB as error, not a missing license', () => {
    expect(checkedRead(null)).toEqual({ ok: false });
  });
  it('reports SQL read failure as error without a write', () => {
    expect(checkedRead({ prepare: () => { throw new Error('synthetic SQL read error'); } })).toEqual({ ok: false });
  });
  it('reports corrupt JSON as error without a fallback trial', () => {
    expect(checkedRead({ prepare: () => ({ get: () => ({ value: '{broken' }) }) })).toEqual({ ok: false });
  });
  it('distinguishes confirmed missing row from a present JSON null', () => {
    expect(checkedRead({ prepare: () => ({ get: () => undefined }) })).toEqual({ ok: true, found: false, value: null });
    expect(checkedRead({ prepare: () => ({ get: () => ({ value: 'null' }) }) })).toEqual({ ok: true, found: true, value: null });
  });
  it('returns only the confirmed parsed row and uses a parameterized read', () => {
    const get = vi.fn(() => ({ value: '{"trialStartedAt":"2026-11-25T09:00:00Z"}' }));
    const prepare = vi.fn(() => ({ get }));
    expect(checkedRead({ prepare }, 'synthetic-license-key')).toEqual({ ok: true, found: true, value: { trialStartedAt: '2026-11-25T09:00:00Z' } });
    expect(prepare).toHaveBeenCalledWith('SELECT value FROM settings WHERE key = ?');
    expect(get).toHaveBeenCalledWith('synthetic-license-key');
  });
});

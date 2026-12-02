import { act, fireEvent, render, screen } from '@testing-library/react';
import { setImmediate } from 'node:timers/promises';
import { afterEach, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';

// Keep the actual WebCrypto PBKDF2 computation; control only when the initial
// empty-store bootstrap's result becomes observable to model slow CI workers.
afterEach(() => vi.restoreAllMocks());

it.each(['before-first', 'after-first'] as const)('keeps staff fixtures when initialization finishes %s login', async (ordering) => {
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  const nativeDeriveBits = crypto.subtle.deriveBits.bind(crypto.subtle);
  let releaseStartup!: () => void;
  const startupGate = new Promise<void>(resolve => { releaseStartup = resolve; });
  let startupDerivation: Promise<ArrayBuffer> | undefined;
  let calls = 0;
  vi.spyOn(crypto.subtle, 'deriveBits').mockImplementation((...args) => {
    const computation = nativeDeriveBits(...args);
    if (++calls === 1) {
      startupDerivation = computation.then(async bits => {
        await startupGate;
        return bits;
      });
      return startupDerivation;
    }
    return computation;
  });

  // The same empty-store initialization as a statically imported usersData
  // module in logoutClearsCart. No real accounts or authentication mocks.
  const { saveUsers, getUsers } = await import('@/data/usersData');
  expect(startupDerivation, 'empty storage should start the real bootstrap hash').toBeDefined();
  saveUsers([
    { id: 'qa-staff-1', username: 'qa-staff-one', password: 'qa-one-password',
      fullName: 'QA Staff One', role: 'employee', permissions: ['pos'], active: true,
      createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'qa-staff-2', username: 'qa-staff-two', password: 'qa-two-password',
      fullName: 'QA Staff Two', role: 'employee', permissions: ['pos'], active: true,
      createdAt: '2026-01-02T00:00:00.000Z' },
  ]);

  const { AuthProvider, useAuth } = await import('@/contexts/AuthContext');
  type Result = { success: boolean; error?: string; requiresPasswordChange?: boolean };
  const attempts: Promise<Result>[] = [];
  function Harness() {
    const { user, login, logout } = useAuth();
    return <>
      <output data-testid="initialization-user">{user?.username ?? 'signed-out'}</output>
      <button onClick={() => attempts.push(login('qa-staff-one', 'qa-one-password'))}>first</button>
      <button onClick={() => attempts.push(login('qa-staff-two', 'qa-two-password'))}>second</button>
      <button onClick={logout}>logout</button>
    </>;
  }
  render(<AuthProvider><Harness /></AuthProvider>);
  // Record only synthetic identity/flag metadata; never passwords, hashes,
  // salts, recovery codes, or session contents.
  const metadata = () => getUsers().map(({ id, username, active }) => ({ id, username, active }));
  console.info('QA fixture-installed', JSON.stringify(metadata()));
  async function settleStartup() {
    await act(async () => {
      releaseStartup();
      await startupDerivation;
      // Drain continuations after native PBKDF2; no timeout changes/retries.
      await setImmediate();
    });
    console.info('QA bootstrap-settled', JSON.stringify(metadata()));
  }

  async function loginOnce(phase: 'first' | 'second') {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: phase }));
      const result = await attempts.shift()!;
      console.info('QA login-result', JSON.stringify({ phase, ...result }));
      expect(result.success, `${phase} login: ${JSON.stringify(result)}`).toBe(true);
    });
  }
  if (ordering === 'before-first') await settleStartup();
  await loginOnce('first');
  expect(screen.getByTestId('initialization-user')).toHaveTextContent('qa-staff-one');
  fireEvent.click(screen.getByRole('button', { name: 'logout' }));
  if (ordering === 'after-first') await settleStartup();
  await loginOnce('second');
  expect(screen.getByTestId('initialization-user')).toHaveTextContent('qa-staff-two');
  expect(getUsers().map(({ id }) => id)).toEqual(['qa-staff-1', 'qa-staff-2']);
  const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS)!);
  expect(persisted.map(({ id }: { id: string }) => id)).toEqual(['qa-staff-1', 'qa-staff-2']);
});

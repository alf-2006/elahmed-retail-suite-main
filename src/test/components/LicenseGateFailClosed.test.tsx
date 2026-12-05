import { useEffect } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LicenseGate from '@/components/license/LicenseGate';
import type { LicenseState } from '@/domain/licensing';

const mocks = vi.hoisted(() => ({ read: vi.fn(), activate: vi.fn(), mounted: vi.fn() }));
vi.mock('@/data/licenseData', () => ({ getLicenseState: mocks.read, activateWithKey: mocks.activate, getCurrentMachineId: () => 'synthetic-machine' }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
const trial: LicenseState = { status: 'trial', daysLeft: 5, trialEndsAt: '2026-12-07T09:00:00Z', licenseKey: null, clockRolledBack: false };
function ProtectedProbe() {
  useEffect(() => { mocks.mounted(); }, []);
  return <div>protected-probe</div>;
}
function mount(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><LicenseGate><ProtectedProbe /></LicenseGate></MemoryRouter>);
}
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(() => { vi.useRealTimers(); });

describe('F17 fail-closed license gate, including child mount effects', () => {
  it.each([
    ['expired', { ...trial, status: 'expired', daysLeft: 0 }],
    ['clock anomaly', { ...trial, clockRolledBack: true }],
    ['not started', { ...trial, status: 'not_started' }],
    ['unknown/pending', undefined],
  ])('never mounts protected children at startup: %s', (_label, state) => {
    mocks.read.mockReturnValue(state);
    mount();
    expect(mocks.mounted).not.toHaveBeenCalled();
    expect(screen.queryByText('protected-probe')).not.toBeInTheDocument();
  });
  it('never mounts children after unreadable storage and retries without permanent denial', () => {
    mocks.read.mockImplementation(() => { throw new Error('synthetic read failure'); });
    mount();
    expect(mocks.mounted).not.toHaveBeenCalled();
    expect(screen.queryByText('protected-probe')).not.toBeInTheDocument();
    mocks.read.mockReturnValue(trial);
    fireEvent.click(screen.getByRole('button', { name: 'إعادة التحقق' }));
    expect(screen.getByText('protected-probe')).toBeInTheDocument();
    expect(mocks.mounted).toHaveBeenCalledTimes(1);
  });
  it('revokes a previously allowed view on read error, then recovers on the ordinary poll', () => {
    mocks.read.mockReturnValue(trial);
    mount();
    mocks.read.mockImplementation(() => { throw new Error('synthetic read failure'); });
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.queryByText('protected-probe')).not.toBeInTheDocument();
    mocks.read.mockReturnValue(trial);
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText('protected-probe')).toBeInTheDocument();
  });
  it.each([undefined, { ...trial, status: 'expired', daysLeft: 0 }, 'read-error'])('keeps /login available during %s', state => {
    mocks.read.mockImplementation(() => { if (state === 'read-error') throw new Error('synthetic'); return state; });
    mount('/login');
    expect(screen.getByText('protected-probe')).toBeInTheDocument();
  });
  it('offers ordinary activation on read error; an approved mock response restores access', () => {
    mocks.read.mockImplementation(() => { throw new Error('synthetic read failure'); });
    mocks.activate.mockReturnValue({ ...trial, status: 'active', daysLeft: Infinity });
    mount();
    expect(mocks.mounted).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('مفتاح التفعيل'), { target: { value: 'approved-fixture-response-only' } });
    fireEvent.click(screen.getByRole('button', { name: 'تفعيل النسخة' }));
    expect(mocks.activate).toHaveBeenCalledWith('approved-fixture-response-only');
    expect(screen.getByText('protected-probe')).toBeInTheDocument();
  });
});

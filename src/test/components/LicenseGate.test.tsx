import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

import LicenseGate from '@/components/license/LicenseGate';
import type { LicenseState } from '@/domain/licensing';

const { getLicenseState, activateWithKey, getCurrentMachineId } = vi.hoisted(() => ({
  getLicenseState: vi.fn<() => LicenseState>(),
  activateWithKey: vi.fn<() => LicenseState>(),
  getCurrentMachineId: vi.fn(() => 'test-machine'),
}));

vi.mock('@/data/licenseData', () => ({
  getLicenseState,
  activateWithKey,
  getCurrentMachineId,
}));

vi.mock('@/hooks/use-toast', () => ({
  toast: vi.fn(),
}));

const renderGate = () => render(
  <MemoryRouter initialEntries={['/']}>
    <LicenseGate>
      <div>بيانات المتجر</div>
    </LicenseGate>
  </MemoryRouter>,
);

const state = (overrides: Partial<LicenseState>): LicenseState => ({
  status: 'trial',
  daysLeft: 5,
  trialEndsAt: '2026-03-15T09:00:00.000Z',
  licenseKey: null,
  clockRolledBack: false,
  ...overrides,
});

describe('LicenseGate clock and expiry acceptance flow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('blocks an anomalous trial, then resumes after the injected trusted time is corrected', async () => {
    let trustedTimeCorrected = false;
    getLicenseState.mockImplementation(() => trustedTimeCorrected
      ? state({ daysLeft: 4 })
      : state({ daysLeft: 5, clockRolledBack: true }));

    renderGate();

    expect(screen.queryByText('بيانات المتجر')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('اضبط التاريخ والوقت تلقائيًا');

    trustedTimeCorrected = true;
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText('بيانات المتجر')).toBeInTheDocument();
  });

  it('keeps a legitimately expired trial blocked until it is activated', async () => {
    getLicenseState.mockReturnValue(state({ status: 'expired', daysLeft: 0, trialEndsAt: '2026-03-01T09:00:00.000Z' }));
    const activated = state({ status: 'active', daysLeft: Number.POSITIVE_INFINITY, licenseKey: 'redacted-test-key' });
    activateWithKey.mockReturnValue(activated);

    renderGate();

    expect(screen.queryByText('بيانات المتجر')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'انتهت الفترة التجريبية' })).toBeInTheDocument();

    act(() => {
      fireEvent.change(screen.getByLabelText('مفتاح التفعيل'), { target: { value: 'test activation input' } });
      fireEvent.click(screen.getByRole('button', { name: 'تفعيل النسخة' }));
    });

    expect(screen.getByText('بيانات المتجر')).toBeInTheDocument();
    expect(activateWithKey).toHaveBeenCalledWith('test activation input');
  });

  it('does not block an active license when the clock is behind local high-water time', () => {
    getLicenseState.mockReturnValue(state({ status: 'active', daysLeft: Number.POSITIVE_INFINITY, licenseKey: 'redacted-test-key' }));

    renderGate();

    expect(screen.getByText('بيانات المتجر')).toBeInTheDocument();
  });
});

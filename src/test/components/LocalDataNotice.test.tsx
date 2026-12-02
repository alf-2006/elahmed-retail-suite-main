import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LocalDataNotice from '@/components/LocalDataNotice';

const mocks = vi.hoisted(() => ({
  fullBackup: vi.fn(),
  toast: vi.fn(),
  hasPermission: vi.fn(() => true),
}));

vi.mock('@/lib/backupRestore', () => ({
  fullBackup: mocks.fullBackup,
}));
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ hasPermission: mocks.hasPermission }),
}));

function renderNotice() {
  return render(
    <MemoryRouter>
      <LocalDataNotice />
    </MemoryRouter>,
  );
}

describe('LocalDataNotice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    delete (window as typeof window & { electron?: unknown }).electron;
    mocks.fullBackup.mockResolvedValue(undefined);
    mocks.hasPermission.mockReturnValue(true);
  });

  it('keeps the risk summary compact and the backup CTA visible', () => {
    renderNotice();

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('بياناتك محفوظة على هذا المتصفح فقط')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /خذ نسخة احتياطية/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'لماذا؟' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/لا يوجد خادم مرتبط/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /إخفاء التنبيه/ })).not.toBeInTheDocument();
  });

  it('reveals the full risk explanation without removing the summary', () => {
    renderNotice();

    fireEvent.click(screen.getByRole('button', { name: 'لماذا؟' }));

    expect(screen.getByRole('button', { name: /إخفاء التفاصيل/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/لا يوجد خادم مرتبط بهذه النسخة/)).toBeInTheDocument();
    expect(screen.getByText(/إذا مسحت بيانات المتصفح/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'الإعدادات ← النسخ الاحتياطي' })).toHaveAttribute('href', '/settings');
    expect(screen.getByText('بياناتك محفوظة على هذا المتصفح فقط')).toBeInTheDocument();
  });

  it('downloads a backup from the visible Arabic CTA and reports success', async () => {
    renderNotice();

    fireEvent.click(screen.getByRole('button', { name: /خذ نسخة احتياطية/ }));

    await waitFor(() => expect(mocks.fullBackup).toHaveBeenCalledTimes(1));
    expect(mocks.toast).toHaveBeenCalledWith({
      title: 'تم تنزيل النسخة الاحتياطية',
      description: 'احفظ الملف في مكان آمن لنقله لأي جهاز آخر.',
    });
  });

  it('does not hide the warning when an old dismissal flag exists', () => {
    localStorage.setItem('elahmed_local_notice_dismissed', '1');

    renderNotice();

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByText('بياناتك محفوظة على هذا المتصفح فقط')).toBeInTheDocument();
  });

  it('is not rendered for the Electron desktop build', () => {
    Object.defineProperty(window, 'electron', {
      configurable: true,
      value: { ipcRenderer: {} },
    });

    renderNotice();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

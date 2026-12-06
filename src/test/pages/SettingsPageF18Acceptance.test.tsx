import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SettingsPage from '@/pages/SettingsPage';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { STORAGE_KEYS } from '@/config';

const toast = vi.fn();

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'f18-owner', fullName: 'مالك F18', role: 'owner' } }),
}));
vi.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: 'ar', setLanguage: vi.fn() }),
}));
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

const renderSettings = () => render(
  <SettingsProvider>
    <SettingsPage />
  </SettingsProvider>,
);

describe('F-18 real settings UI acceptance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => cleanup());

  it('saves normalized company settings and reflects them after a fresh page mount', () => {
    const first = renderSettings();
    const textboxes = screen.getAllByRole('textbox');

    fireEvent.change(textboxes[0], { target: { value: '  متجر F18 الجديد  ' } });
    fireEvent.change(textboxes[1], { target: { value: ' ش. ذ. م. م ' } });
    fireEvent.change(textboxes[2], { target: { value: ' فرع الاختبار ' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: '✅ تم الحفظ' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS) ?? '{}')).toMatchObject({
      companyName: 'متجر F18 الجديد',
      companySuffix: 'ش. ذ. م. م',
      branchName: 'فرع الاختبار',
    });

    first.unmount();
    renderSettings();

    expect(screen.getByDisplayValue('متجر F18 الجديد')).toBeTruthy();
    expect(screen.getByDisplayValue('ش. ذ. م. م')).toBeTruthy();
    expect(screen.getByDisplayValue('فرع الاختبار')).toBeTruthy();

    const secondPass = screen.getAllByRole('textbox');
    fireEvent.change(secondPass[0], { target: { value: 'متجر F18 البديل' } });
    fireEvent.change(secondPass[1], { target: { value: 'ذ.م.م' } });
    fireEvent.change(secondPass[2], { target: { value: 'فرع بديل' } });
    fireEvent.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS) ?? '{}')).toMatchObject({
      companyName: 'متجر F18 البديل',
      companySuffix: 'ذ.م.م',
      branchName: 'فرع بديل',
    });
    expect(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS)).not.toContain('متجر F18 الجديد');
    expect(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS)).not.toContain('فرع الاختبار');

    cleanup();
    renderSettings();

    expect(screen.getByDisplayValue('متجر F18 البديل')).toBeTruthy();
    expect(screen.getByDisplayValue('ذ.م.م')).toBeTruthy();
    expect(screen.getByDisplayValue('فرع بديل')).toBeTruthy();
    expect(screen.queryByDisplayValue('متجر F18 الجديد')).toBeNull();
    expect(screen.queryByDisplayValue('فرع الاختبار')).toBeNull();
  });
});

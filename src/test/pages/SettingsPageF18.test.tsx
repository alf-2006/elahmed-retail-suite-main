import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsPage from '@/pages/SettingsPage';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { STORAGE_KEYS } from '@/config';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'owner-1', role: 'owner' } }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function renderSettings() {
  return render(
    <SettingsProvider>
      <ThemeProvider>
        <LanguageProvider>
          <SettingsPage />
        </LanguageProvider>
      </ThemeProvider>
    </SettingsProvider>,
  );
}

function fieldByLabel(labelText: string, occurrence = 0) {
  const labels = screen.getAllByText(labelText, { selector: 'label' });
  const control = labels[occurrence]?.parentElement?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
  if (!control) throw new Error(`Could not find form control for ${labelText}`);
  return control;
}

describe('SettingsPage F18 — general settings save and remount', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists company fields when the general-tab save button is used, then restores them after remount', async () => {
    const firstMount = renderSettings();

    fireEvent.change(fieldByLabel('اسم الشركة'), { target: { value: 'محل الاختبار' } });
    fireEvent.change(fieldByLabel('اسم الفرع'), { target: { value: 'فرع الاختبار' } });
    fireEvent.change(fieldByLabel('عنوان الفرع'), { target: { value: 'شارع الاختبار ١٢' } });
    fireEvent.click(screen.getByRole('button', { name: /^حفظ$/ }));

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SETTINGS) ?? '{}')).toMatchObject({
        companyName: 'محل الاختبار',
        branchName: 'فرع الاختبار',
        branchAddress: 'شارع الاختبار ١٢',
      });
    });

    firstMount.unmount();
    renderSettings();

    expect(fieldByLabel('اسم الشركة')).toHaveValue('محل الاختبار');
    expect(fieldByLabel('اسم الفرع')).toHaveValue('فرع الاختبار');
    expect(fieldByLabel('عنوان الفرع')).toHaveValue('شارع الاختبار ١٢');
  });
});

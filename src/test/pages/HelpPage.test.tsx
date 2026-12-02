import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import HelpPage from '@/pages/HelpPage';

describe('Arabic cashier guides', () => {
  it('opens the actual bundled checklist, handbook and FAQ with working cross links', () => {
    render(<HelpPage />);
    fireEvent.click(screen.getByRole('button', { name: 'فتح قائمة فحص اليوم الأول' }));
    const document = screen.getByTestId('guide-document');
    expect(within(document).getByRole('heading', { name: 'قائمة فحص اليوم الأول' })).toBeVisible();
    expect(within(document).getAllByRole('checkbox').length).toBeGreaterThan(20);
    expect(within(document).getByText(/هاتف تدريب أ/)).toBeVisible();
    fireEvent.click(within(document).getByRole('link', { name: 'التالي: كتيب التدريب' }));
    expect(screen.getByRole('heading', { name: 'كتيب تدريب صاحب المحل والكاشير' })).toBeVisible();
    fireEvent.click(within(document).getByRole('link', { name: 'خطوات التحقق الآمن' }));
    expect(screen.getByRole('heading', { name: 'ظهرت نتيجة غير واضحة بعد التأكيد' })).toHaveAttribute('id', 'guide-ظهرت-نتيجة-غير-واضحة-بعد-التأكيد');
    fireEvent.click(within(document).getByRole('link', { name: 'الفهرس' }));
    expect(screen.getByRole('heading', { name: 'دليل تشغيل المحل' })).toBeVisible();
  });

  it('has one customer step, a confirmation warning and no false daily-backup promise', () => {
    render(<HelpPage />);
    fireEvent.click(screen.getByRole('button', { name: 'نقطة البيع' }));
    expect(screen.getAllByText('اختيار العميل', { exact: true })).toHaveLength(1);
    expect(screen.getByText(/راجع المبلغ ثم اضغط تأكيد الدفع مرة واحدة/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'الأسئلة الشائعة' }));
    const backup = screen.getByRole('button', { name: 'كيف أعمل نسخة احتياطية من البيانات؟' });
    expect(backup).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(backup);
    expect(backup).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/النسخ التلقائي غير مفعّل افتراضياً/)).toBeVisible();
    expect(screen.queryByText(/نسخ احتياطية تلقائية يومياً/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'كيف أضيف مستخدم (كاشير) جديد؟' }));
    expect(screen.getByText(/صفحة المستخدمين \/users/)).toBeVisible();
  });
});

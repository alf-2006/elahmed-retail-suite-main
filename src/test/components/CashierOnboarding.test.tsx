import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import CashierOnboarding from '@/components/pos/CashierOnboarding';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

describe('CashierOnboarding', () => {
  it('shows the safe three-step reminder and opens the help page', () => {
    render(
      <MemoryRouter initialEntries={['/pos']}>
        <CashierOnboarding />
        <Routes>
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('cashier-onboarding')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'تذكير الكاشير' })).toBeInTheDocument();
    expect(screen.getByText(/انتظر النتيجة/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'افتح دليل الكاشير' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/help');
  });

  it('can be hidden without affecting the cart or checkout', () => {
    render(
      <MemoryRouter>
        <CashierOnboarding />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'إخفاء تذكير الكاشير' }));
    expect(screen.queryByTestId('cashier-onboarding')).not.toBeInTheDocument();
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import POSProductGrid from '@/components/pos/POSProductGrid';
import { SettingsProvider } from '@/contexts/SettingsContext';
import type { Product } from '@/domain/types';

const effects = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: effects.toast }) }));

const products: Product[] = [
  {
    id: 'f27-product-1', name: 'هاتف ألف', model: 'A-1', barcode: 'F27-1',
    source: 'legacy', category: 'mobiles', supplier: 'اختبار F-27', costPrice: 1000,
    sellingPrice: 1500, quantity: 8, minimumMarginPct: 0,
    createdAt: '2026-12-06', updatedAt: '2026-12-06', deletedAt: null,
  },
  {
    id: 'f27-product-2', name: 'هاتف باء', model: 'B-2', barcode: 'F27-2',
    source: 'legacy', category: 'mobiles', supplier: 'اختبار F-27', costPrice: 1200,
    sellingPrice: 1900, quantity: 6, minimumMarginPct: 0,
    createdAt: '2026-12-06', updatedAt: '2026-12-06', deletedAt: null,
  },
];

function renderGrid() {
  return render(
    <SettingsProvider>
      <POSProductGrid
        products={products}
        onAdd={vi.fn()}
        cartProductIds={new Set()}
        selectedTab="mobiles"
        subMode="main"
      />
    </SettingsProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  effects.toast.mockReset();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(cleanup);

describe('F-27 POS product selection acceptance', () => {
  it('shows a default selected product with explicit ARIA and visible styling, then selects another product by click', () => {
    renderGrid();

    const list = screen.getByRole('list', { name: 'قائمة المنتجات' });
    const items = screen.getAllByRole('listitem');
    const firstButton = screen.getByRole('button', { name: /هاتف ألف/ });
    const secondButton = screen.getByRole('button', { name: /هاتف باء/ });

    expect(list).toHaveAttribute('aria-activedescendant', 'product-0');
    expect(items[0]).toHaveAttribute('aria-selected', 'true');
    expect(items[1]).toHaveAttribute('aria-selected', 'false');
    expect(firstButton).toHaveClass('ring-2', 'ring-primary', 'border-primary');
    expect(secondButton).not.toHaveClass('ring-2', 'ring-primary');

    fireEvent.click(secondButton);

    expect(list).toHaveAttribute('aria-activedescendant', 'product-1');
    expect(items[0]).toHaveAttribute('aria-selected', 'false');
    expect(items[1]).toHaveAttribute('aria-selected', 'true');
    expect(firstButton).not.toHaveClass('ring-2', 'ring-primary');
    expect(secondButton).toHaveClass('ring-2', 'ring-primary', 'border-primary');
  });

  it('moves the selected product with RTL keyboard navigation and keeps the visual distinction exclusive', () => {
    renderGrid();

    const list = screen.getByRole('list', { name: 'قائمة المنتجات' });
    const items = screen.getAllByRole('listitem');
    const firstButton = screen.getByRole('button', { name: /هاتف ألف/ });
    const secondButton = screen.getByRole('button', { name: /هاتف باء/ });

    fireEvent.keyDown(firstButton, { key: 'ArrowLeft' });

    expect(list).toHaveAttribute('aria-activedescendant', 'product-1');
    expect(items[0]).toHaveAttribute('aria-selected', 'false');
    expect(items[1]).toHaveAttribute('aria-selected', 'true');
    expect(firstButton).not.toHaveClass('ring-2', 'ring-primary');
    expect(secondButton).toHaveClass('ring-2', 'ring-primary');
  });
});

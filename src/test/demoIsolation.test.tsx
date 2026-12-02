import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DemoPage, { DEMO_IFRAME_SRC_DOC } from '@/demo/DemoPage';
import { addDemoProduct, checkoutDemo, createDemoState, demoCartTotal, resetDemoState } from '@/demo/demoModel';

describe('safe demo isolation', () => {
  it('starts with sample activity and keeps all state in fresh in-memory snapshots', () => {
    const first = createDemoState();
    const second = createDemoState();

    expect(first.products.length).toBeGreaterThan(0);
    expect(first.sales).toHaveLength(2);
    expect(first.cart).toEqual([]);
    expect(first.products).not.toBe(second.products);

    const withCart = addDemoProduct(first, 'charger');
    expect(withCart.cart).toEqual(['charger']);
    expect(first.cart).toEqual([]);
    expect(demoCartTotal(withCart)).toBe(390);
  });

  it('checkout changes only the demo snapshot and reset restores sample state', () => {
    const before = createDemoState();
    const sold = checkoutDemo(addDemoProduct(before, 'charger'));
    const chargerBefore = before.products.find((product) => product.id === 'charger');
    const chargerAfter = sold.products.find((product) => product.id === 'charger');

    expect(chargerBefore?.stock).toBe(21);
    expect(chargerAfter?.stock).toBe(20);
    expect(sold.sales[0]).toMatchObject({ productName: 'شاحن سريع 25W', total: 390, payment: 'نقدي' });
    expect(before.sales).toHaveLength(2);

    const reset = resetDemoState();
    expect(reset.cart).toEqual([]);
    expect(reset.sales).toHaveLength(2);
    expect(reset.products.find((product) => product.id === 'charger')?.stock).toBe(21);
  });

  it('renders an opaque-origin iframe and never invokes live localStorage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    render(<DemoPage />);

    const iframe = screen.getByTitle('عرض نقطة البيع الآمن — بيانات وهمية فقط');
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
    expect(iframe).toHaveAttribute('srcdoc');
    expect(iframe.getAttribute('srcdoc')).not.toContain('https://');
    expect(DEMO_IFRAME_SRC_DOC).not.toMatch(/(?:localStorage|indexedDB)\s*\./i);
    expect(DEMO_IFRAME_SRC_DOC).not.toMatch(/fetch\s*\(/i);
    expect(setItem).not.toHaveBeenCalled();
    expect(getItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'مسح بيانات التجربة' }));
    expect(screen.getByRole('status')).toHaveTextContent('جارٍ إعادة العرض');
    setItem.mockRestore();
    getItem.mockRestore();
  });
});

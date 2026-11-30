import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config';
import type { Sale } from '@/domain/types';

// المنتجات تُحفظ في عدة مفاتيح حسب المصدر — نزوّد مستودع المنتجات الافتراضي فقط.
vi.mock('@/repositories/productRepository', async () => {
  const actual = await vi.importActual<typeof import('@/repositories/productRepository')>(
    '@/repositories/productRepository',
  );
  return {
    ...actual,
    getAllInventoryProducts: () => [
      {
        id: 'prod-1',
        name: 'iPhone 12',
        category: 'Mobiles',
        barcode: '111',
        source: 'mobile',
        quantity: 1,
        sellingPrice: 10500,
        costPrice: 8000,
      },
    ],
  };
});

function makeSale(): Sale {
  return {
    id: 'sale-qr-1',
    invoiceNumber: 'SAL-000050',
    date: new Date().toISOString(),
    items: [
      { productId: 'prod-1', name: 'iPhone 12', qty: 2, price: 10500, cost: 8000, lineDiscount: 0 },
    ],
    subtotal: 21000,
    discount: 0,
    total: 21000,
    totalCost: 16000,
    grossProfit: 5000,
    marginPct: 23.8,
    paymentMethod: 'cash',
    employee: 'admin',
    voidedAt: null,
    voidReason: null,
    voidedBy: null,
  };
}

beforeEach(() => {
  localStorage.clear();
});

describe('الإرجاع السريع من قائمة المبيعات', () => {
  it('يخصم مبلغ الاسترداد من الخزنة ويسجل حركة مخزون', async () => {
    const { recordDefaultWalletMovement, getTotalBalance } = await import('@/data/walletsData');
    const { registerQuickReturn } = await import('@/services/quickReturnService');
    await recordDefaultWalletMovement('deposit', 50000, 'رصيد افتتاحي', 'seed', 'manual');

    const result = await registerQuickReturn({
      sale: makeSale(),
      lines: [
        { productId: 'prod-1', name: 'iPhone 12', soldQty: 2, price: 10500, returnQty: 1, reason: 'عيب' },
      ],
      reason: 'iPhone 12: عيب',
      processedBy: 'admin',
    });

    expect(result.totalRefund).toBe(10500);
    expect(result.walletPosted).toBe(true);
    expect(await getTotalBalance()).toBe(50000 - 10500);

    const movements = JSON.parse(localStorage.getItem(STORAGE_KEYS.STOCK_MOVEMENTS) ?? '[]');
    expect(movements.some((m: { type: string }) => m.type === 'return')).toBe(true);

    const returns = JSON.parse(localStorage.getItem(STORAGE_KEYS.RETURNS) ?? '[]');
    expect(returns[0].originalInvoiceNumber).toBe('SAL-000050');
    expect(returns[0].totalRefund).toBe(10500);
    expect(result.fullyReturned).toBe(false);
  });

  it('يعتبر الفاتورة مرتجعة بالكامل لو رجعت كل الكميات', async () => {
    const { registerQuickReturn } = await import('@/services/quickReturnService');
    const result = await registerQuickReturn({
      sale: makeSale(),
      lines: [
        { productId: 'prod-1', name: 'iPhone 12', soldQty: 2, price: 10500, returnQty: 2, reason: '' },
      ],
      reason: 'إرجاع كامل',
      processedBy: 'admin',
    });
    expect(result.totalRefund).toBe(21000);
    expect(result.fullyReturned).toBe(true);
  });

  it('ما يعتبرش الفاتورة كاملة لو اتساب منها كمية', async () => {
    const { registerQuickReturn } = await import('@/services/quickReturnService');
    const sale = makeSale();
    sale.items = [
      { productId: 'prod-1', name: 'iPhone 12', qty: 2, price: 10500, cost: 8000, lineDiscount: 0 },
      { productId: 'prod-2', name: 'جراب', qty: 1, price: 100, cost: 50, lineDiscount: 0 },
    ];
    sale.subtotal = 21100;
    sale.total = 21100;
    sale.totalCost = 16050;
    const result = await registerQuickReturn({
      sale,
      lines: [
        { productId: 'prod-1', name: 'iPhone 12', soldQty: 2, price: 10500, returnQty: 2, reason: '' },
        { productId: 'prod-2', name: 'جراب', soldQty: 1, price: 100, returnQty: 0, reason: '' },
      ],
      reason: 'إرجاع جزئي',
      processedBy: 'admin',
    });
    expect(result.fullyReturned).toBe(false);
  });

  it('يرفض الإرجاع بدون كمية محددة', async () => {
    const { registerQuickReturn } = await import('@/services/quickReturnService');
    await expect(
      registerQuickReturn({
        sale: makeSale(),
        lines: [
          { productId: 'prod-1', name: 'iPhone 12', soldQty: 2, price: 10500, returnQty: 0, reason: '' },
        ],
        reason: 'x',
        processedBy: 'admin',
      }),
    ).rejects.toThrow('حدد كمية مرتجعة');
  });

  it('لا يسمح بإرجاع كمية أكبر من المتاح (حماية من التلاعب)', async () => {
    const { registerQuickReturn } = await import('@/services/quickReturnService');
    await expect(
      registerQuickReturn({
        sale: makeSale(),
        lines: [
          { productId: 'prod-1', name: 'iPhone 12', soldQty: 2, price: 10500, returnQty: 3, reason: '' },
        ],
        reason: 'x',
        processedBy: 'admin',
      }),
    ).rejects.toThrow();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processSale } from '@/services/saleService';
import { getBatches, saveBatches } from '@/data/batchesData';
import { getProductById, saveProduct, incrementProductQuantity } from '@/repositories/productRepository';
import { getAllSales, saveSale } from '@/repositories/saleRepository';
import { getAllMovements, saveMovements } from '@/repositories/stockRepository';
import { saveAuditEntries } from '@/repositories/auditRepository';
import { getWallets, getTransactions, recordSalePayment } from '@/data/walletsData';
import { STORAGE_KEYS } from '@/config';
import type { CartItem, Product, ProductBatch } from '@/domain/types';
import { seedOrdinaryTrial } from '@/test/licenseFixture';

const product: Product = {
  id: 'test-real-stock', name: 'Test phone', model: 'X1', barcode: 'TEST-ONLY',
  category: 'mobiles', source: 'legacy', supplier: 'Test supplier', costPrice: 1000,
  sellingPrice: 12490, quantity: 8, minimumMarginPct: 0,
  createdAt: '2026-12-02', updatedAt: '2026-12-02', deletedAt: null,
};
const row = (qty: number, overrides: Partial<Product> = {}, lineDiscount = 0): CartItem => ({
  product: { ...product, ...overrides }, qty, lineDiscount,
});
const batch = (id: string, qty: number, cost: number, date = '2026-01-01'): ProductBatch => ({
  id, productId: product.id, inventoryType: 'mobile', productName: product.name,
  costPrice: cost, salePrice: product.sellingPrice, quantity: qty, remainingQty: qty,
  purchaseDate: date, supplier: 'Test', notes: '', createdAt: date, updatedAt: date,
});
function snapshotStorage() {
  return Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => {
    const key = localStorage.key(i)!;
    return [key, localStorage.getItem(key)];
  }));
}
// Same ordinary cash persistence sequence as CheckoutSidebar; real service and repositories.
async function checkout(cart: CartItem[]) {
  const result = processSale(cart, 0, 'cash', 'test-user', 'Test');
  saveSale(result.sale);
  saveMovements(result.stockMovements);
  saveAuditEntries(result.auditEntries);
  result.stockMovements.forEach(m => incrementProductQuantity(m.productId, m.quantityChange));
  await recordSalePayment(result.sale);
  return result;
}
beforeEach(async () => {
  localStorage.clear();
  seedOrdinaryTrial();
  saveProduct(product);
  saveBatches([]);
  localStorage.setItem('gx_invoice_counter_sales', '73');
  // Initialize the local drawer before the read-only rejection snapshot.
  await getWallets();
  vi.restoreAllMocks();
});

describe('real stock aggregate at sale commit', () => {
  it.each([
    { quantities: [9], withBatches: false },
    { quantities: [5, 4], withBatches: false },
    { quantities: [4, 5], withBatches: false },
    { quantities: [9], withBatches: true },
    { quantities: [5, 4], withBatches: true },
    { quantities: [4, 5], withBatches: true },
  ])('rejects total nine ($quantities, batches=$withBatches) without any storage or FIFO commit effect', async ({ quantities, withBatches }) => {
    if (withBatches) saveBatches([batch('old', 3, 900), batch('new', 5, 1100, '2026-02-01')]);
    const before = snapshotStorage();
    const setItem = vi.spyOn(localStorage, 'setItem');
    await expect(checkout(quantities.map(q => row(q)))).rejects.toThrow(/المطلوب: 9/);
    expect(setItem).not.toHaveBeenCalled();
    expect(snapshotStorage()).toEqual(before);
    expect(getProductById(product.id)?.quantity).toBe(8);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('73');
    expect(getAllSales()).toHaveLength(0);
    expect(getAllMovements()).toHaveLength(0);
    expect(await getTransactions()).toHaveLength(0);
    expect((await getWallets())[0].balance).toBe(0);
  });

  it('rejects duplicate business id even with different price, barcode, label, source and warehouse', () => {
    const before = snapshotStorage();
    expect(() => processSale([row(5), row(4, {
      name: 'Another cart label', barcode: 'OTHER-SCAN', sellingPrice: 12000,
      warehouseId: 'other', source: 'mobile',
    })], 0, 'cash', 'test', 'Test')).toThrow(/المطلوب: 9/);
    expect(snapshotStorage()).toEqual(before);
  });

  it.each(['none', 'full', 'partial'])('ordinary local checkout sells exact eight with %s batches', async (mode) => {
    if (mode === 'full') saveBatches([batch('old', 3, 900), batch('new', 5, 1100, '2026-02-01')]);
    if (mode === 'partial') saveBatches([batch('old', 2, 900)]);
    const result = await checkout([row(5), row(3, { sellingPrice: 12000 }, 300)]);
    expect(result.sale.items.map(i => i.qty)).toEqual([5, 3]);
    expect(result.sale.total).toBe(98150);
    expect(result.stockMovements.map(m => [m.previousQuantity, m.newQuantity])).toEqual([[8, 3], [3, 0]]);
    expect(getProductById(product.id)?.quantity).toBe(0);
    expect(getAllSales()).toHaveLength(1);
    expect(getAllMovements()).toHaveLength(2);
    expect(localStorage.getItem('gx_invoice_counter_sales')).toBe('74');
    expect((await getWallets())[0].balance).toBe(result.sale.total);
    expect(await getTransactions()).toHaveLength(1);
    expect(getBatches().every(b => b.remainingQty === 0)).toBe(true);
    expect(result.sale.totalCost).toBe(mode === 'full' ? 8200 : mode === 'partial' ? 7800 : 8000);
    if (mode === 'full') {
      expect(result.sale.items.map(i => i.batches?.map(b => [b.batchId, b.qtyFromBatch]))).toEqual([
        [['old', 3], ['new', 2]], [['new', 3]],
      ]);
      expect(result.sale.items[1].batches?.[0].salePrice).toBe(11900);
    }
    console.log(`LOCAL REAL CHECKOUT: ${mode} batches, qty=5+3, stock=8->0, counter=73->74, invoices=1, movements=2, drawer=${result.sale.total}`);
  });

  it('keeps distinct ids separate even with the same barcode and label', () => {
    const result = processSale([row(5), row(4, { id: 'other-product' })], 0, 'cash', 'test', 'Test');
    expect(result.stockMovements.map(m => m.newQuantity)).toEqual([3, 4]);
  });

  it('does not reserve stock for held carts', () => {
    localStorage.setItem(STORAGE_KEYS.HELD_INVOICES, JSON.stringify([{ id: 'held-test', cart: [row(8)] }]));
    const held = localStorage.getItem(STORAGE_KEYS.HELD_INVOICES);
    expect(processSale([row(5), row(3)], 0, 'cash', 'test', 'Test').sale.items).toHaveLength(2);
    expect(localStorage.getItem(STORAGE_KEYS.HELD_INVOICES)).toBe(held);
  });

  it('preserves explicit backorder setting and consumes real batches only once', () => {
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({ blockSaleWithoutStock: false }));
    saveBatches([batch('old', 3, 900)]);
    const result = processSale([row(5), row(4)], 0, 'cash', 'test', 'Test');
    expect(result.stockMovements.map(m => [m.previousQuantity, m.newQuantity])).toEqual([[8, 3], [3, -1]]);
    expect(getBatches()[0].remainingQty).toBe(0);
    expect(result.sale.items.flatMap(i => i.batches ?? []).filter(b => b.batchId === 'old')
      .reduce((sum, b) => sum + b.qtyFromBatch, 0)).toBe(3);
  });

  it.each([undefined, true, 'malformed'])('defaults to blocking stock for setting %s', (setting) => {
    if (setting === 'malformed') localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, '{');
    else if (setting !== undefined) localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify({ blockSaleWithoutStock: setting }));
    expect(() => processSale([row(5), row(4)], 0, 'cash', 'test', 'Test')).toThrow(/المطلوب: 9/);
  });
});

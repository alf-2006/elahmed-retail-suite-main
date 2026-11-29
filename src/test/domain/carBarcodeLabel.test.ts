import { beforeEach, describe, expect, it } from 'vitest';
import { getAllInventoryProducts } from '@/repositories/productRepository';
import { buildItemBarcode } from '@/domain/barcodeNormalize';
import { STORAGE_KEYS } from '@/config';

const carId = 'd3dd76ec-80cd-43f3-bc4f-81e486aab1e6';

beforeEach(() => {
  localStorage.clear();
});

function seedCar() {
  localStorage.setItem(STORAGE_KEYS.CARS, JSON.stringify([{
    id: carId,
    name: 'تويوتا كامري',
    model: '2020',
    year: 2020,
    purchasePrice: 400000,
    salePrice: 450000,
    quantity: 1,
    condition: 'used',
    createdAt: new Date().toISOString(),
  }]));
}

describe('car barcode labels', () => {
  it('derives a short scannable code instead of the raw UUID', () => {
    seedCar();
    const car = getAllInventoryProducts().find(p => p.id === carId);
    expect(car).toBeDefined();
    expect(car!.barcode).not.toBe(carId);
    expect(car!.barcode).toMatch(/^GX-CAR-[0-9A-Z]{7}$/);
    expect(car!.barcode).toBe(buildItemBarcode('GX-CAR', carId));
  });

  it('replaces a stored UUID barcode with the derived code', () => {
    seedCar();
    const car = getAllInventoryProducts().find(p => p.id === carId);
    expect(car!.barcode).toBe(buildItemBarcode('GX-CAR', carId));
  });

  it('keeps a real, scannable mobile barcode untouched', () => {
    localStorage.setItem(STORAGE_KEYS.MOBILES, JSON.stringify([{
      id: 'mobile-1',
      name: 'Samsung A55',
      model: 'A55',
      barcode: 'MOB-ABC123',
      condition: 'new',
      purchasePrice: 18000,
      salePrice: 20000,
      quantity: 1,
      createdAt: new Date().toISOString(),
    }]));
    const mobile = getAllInventoryProducts().find(p => p.id === 'mobile-1');
    expect(mobile!.barcode).toBe('MOB-ABC123');
  });

  it('derives a prefixed code for a mobile without barcode', () => {
    localStorage.setItem(STORAGE_KEYS.MOBILES, JSON.stringify([{
      id: 'mobile-2',
      name: 'Samsung A55',
      model: 'A55',
      condition: 'new',
      purchasePrice: 18000,
      salePrice: 20000,
      quantity: 1,
      createdAt: new Date().toISOString(),
    }]));
    const mobile = getAllInventoryProducts().find(p => p.id === 'mobile-2');
    expect(mobile!.barcode).toMatch(/^GX-M-[0-9A-Z]{7}$/);
  });
});

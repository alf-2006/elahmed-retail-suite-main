import { describe, expect, it } from 'vitest';
import { carPriceError } from '@/data/carsData';
import { usedDevicePriceError } from '@/data/usedDevicesData';
import { MAX_MONEY_AMOUNT } from '@/domain/money';

describe('car price limits', () => {
  it('accepts normal prices', () => {
    expect(carPriceError({ purchasePrice: 450000, salePrice: 470000 })).toBeNull();
    expect(carPriceError({ purchasePrice: 0, salePrice: 0 })).toBeNull();
  });

  it('rejects a purchase price above the limit', () => {
    expect(carPriceError({ purchasePrice: 1_000_000_000_000_000, salePrice: 0 })).toContain('الحد الأقصى');
  });

  it('rejects negative and non-finite prices', () => {
    expect(carPriceError({ purchasePrice: -1, salePrice: 0 })).not.toBeNull();
    expect(carPriceError({ purchasePrice: 0, salePrice: Number.NaN })).not.toBeNull();
  });

  it('accepts exactly the maximum', () => {
    expect(carPriceError({ purchasePrice: MAX_MONEY_AMOUNT, salePrice: MAX_MONEY_AMOUNT })).toBeNull();
  });
});

describe('used device price limits', () => {
  it('accepts normal prices', () => {
    expect(usedDevicePriceError({ purchasePrice: 5000, salePrice: 7000 })).toBeNull();
  });

  it('rejects huge purchase price', () => {
    expect(usedDevicePriceError({ purchasePrice: 1e15, salePrice: 0 })).toContain('الحد الأقصى');
  });

  it('rejects negative sale price', () => {
    expect(usedDevicePriceError({ purchasePrice: 100, salePrice: -50 })).not.toBeNull();
  });
});

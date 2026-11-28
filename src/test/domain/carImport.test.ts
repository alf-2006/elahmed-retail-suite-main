import { describe, expect, it } from 'vitest';
import {
  buildImportedCar,
  carDedupeKey,
  isValidCarYear,
  parseCarCondition,
  partitionImportedCars,
} from '@/domain/cars/carImport';

const NOW = new Date('2026-06-01T00:00:00Z');

describe('parseCarCondition', () => {
  it('maps Arabic exported labels back to internal values', () => {
    expect(parseCarCondition('جديد')).toBe('new');
    expect(parseCarCondition('مستعمل')).toBe('used');
    expect(parseCarCondition('مستعملة')).toBe('used');
  });

  it('keeps English values and defaults unknown ones to new', () => {
    expect(parseCarCondition('used')).toBe('used');
    expect(parseCarCondition('New')).toBe('new');
    expect(parseCarCondition('')).toBe('new');
    expect(parseCarCondition(undefined)).toBe('new');
    expect(parseCarCondition('حالة غريبة')).toBe('new');
  });
});

describe('isValidCarYear', () => {
  it('accepts years between 1950 and next year', () => {
    expect(isValidCarYear(1950, NOW)).toBe(true);
    expect(isValidCarYear(2022, NOW)).toBe(true);
    expect(isValidCarYear(2027, NOW)).toBe(true);
  });

  it('rejects out of range and non-integer years', () => {
    expect(isValidCarYear(1949, NOW)).toBe(false);
    expect(isValidCarYear(400000, NOW)).toBe(false);
    expect(isValidCarYear(2022.5, NOW)).toBe(false);
    expect(isValidCarYear('abc', NOW)).toBe(false);
    expect(isValidCarYear('', NOW)).toBe(false);
  });
});

describe('buildImportedCar', () => {
  it('normalizes a valid row', () => {
    const { car, error } = buildImportedCar(
      { name: ' تويوتا ', model: 'كامري', year: '2022', condition: 'مستعمل', purchasePrice: '470000', salePrice: -5 },
      NOW,
    );
    expect(error).toBeUndefined();
    expect(car.name).toBe('تويوتا');
    expect(car.year).toBe(2022);
    expect(car.condition).toBe('used');
    expect(car.purchasePrice).toBe(470000);
    expect(car.salePrice).toBe(0);
  });

  it('rejects a missing name', () => {
    const { error } = buildImportedCar({ name: '   ', year: 2020 }, NOW);
    expect(error).toContain('اسم السيارة');
  });

  it('rejects an invalid year', () => {
    const { error } = buildImportedCar({ name: 'لاند كروزر', year: 400000 }, NOW);
    expect(error).toContain('سنة الصنع');
  });
});

describe('partitionImportedCars', () => {
  it('skips duplicates of existing cars and of earlier rows in the same file', () => {
    const existing = [{ name: 'تويوتا كامري', plateNumber: 'ABC 123' }];
    const rows = [
      { name: 'تويوتا كامري', plateNumber: 'abc 123', year: 2022 },
      { name: 'هيونداي النترا', plateNumber: 'XYZ 999', year: 2021 },
      { name: 'هيونداي النترا', plateNumber: 'XYZ 999', year: 2021 },
      { name: 'سيارة غريبة', plateNumber: '', year: 3000 },
    ];
    const result = partitionImportedCars(rows, existing, NOW);
    expect(result.toImport.map((car) => car.name)).toEqual(['هيونداي النترا']);
    expect(result.skippedDuplicates).toEqual(['تويوتا كامري', 'هيونداي النترا']);
    expect(result.skippedInvalid).toHaveLength(1);
    expect(result.skippedInvalid[0].name).toBe('سيارة غريبة');
  });

  it('uses a case/space insensitive dedupe key', () => {
    expect(carDedupeKey({ name: ' Toyota  Camry ', plateNumber: 'A 1' })).toBe(
      carDedupeKey({ name: 'toyota camry', plateNumber: 'a 1' }),
    );
  });
});

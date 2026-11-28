export type CarConditionValue = 'new' | 'used';

export interface ImportedCarShape {
  name: string;
  model: string;
  year: number;
  color: string;
  plateNumber: string;
  licenseExpiry: string;
  condition: CarConditionValue;
  category: string;
  purchasePrice: number;
  salePrice: number;
  notes: string;
}

const MIN_CAR_YEAR = 1950;

/** Maps Arabic/English condition labels (as produced by Excel export) to the car condition value. */
export function parseCarCondition(input: unknown): CarConditionValue {
  const value = String(input ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  if (!value) return 'new';
  if (value === 'used' || value === 'مستعمل' || value === 'مستعملة' || value === 'مستعمل car') return 'used';
  return 'new';
}

export function maxCarYear(now: Date = new Date()): number {
  return now.getFullYear() + 1;
}

export function isValidCarYear(year: unknown, now: Date = new Date()): boolean {
  const value = Number(year);
  return Number.isFinite(value) && Number.isInteger(value) && value >= MIN_CAR_YEAR && value <= maxCarYear(now);
}

function normalizeMoney(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
}

/** Stable key used to detect a car that is already in inventory (same name + plate). */
export function carDedupeKey(car: { name?: string; plateNumber?: string }): string {
  const name = String(car.name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const plate = String(car.plateNumber ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return `${name}|${plate}`;
}

export interface CarImportResult {
  car: ImportedCarShape;
  error?: string;
}

/** Validates and normalizes a single row coming from the Excel mapping dialog. */
export function buildImportedCar(row: Record<string, unknown>, now: Date = new Date()): CarImportResult {
  const name = String(row.name ?? '').trim();
  const base: ImportedCarShape = {
    name,
    model: String(row.model ?? '').trim(),
    year: Number(row.year),
    color: String(row.color ?? '').trim(),
    plateNumber: String(row.plateNumber ?? '').trim(),
    licenseExpiry: String(row.licenseExpiry ?? '').trim(),
    condition: parseCarCondition(row.condition),
    category: String(row.category ?? '').trim(),
    purchasePrice: normalizeMoney(row.purchasePrice),
    salePrice: normalizeMoney(row.salePrice),
    notes: String(row.notes ?? '').trim(),
  };
  if (!name) return { car: base, error: 'اسم السيارة مطلوب' };
  if (!isValidCarYear(base.year, now)) {
    return { car: base, error: `سنة الصنع غير صحيحة (${String(row.year ?? '')})` };
  }
  return { car: base };
}

export interface CarImportPartition {
  toImport: ImportedCarShape[];
  skippedDuplicates: string[];
  skippedInvalid: { name: string; reason: string }[];
}

/**
 * Splits imported rows into importable cars, duplicates of existing inventory
 * (or of an earlier row in the same file) and invalid rows.
 */
export function partitionImportedCars(
  rows: Record<string, unknown>[],
  existing: { name?: string; plateNumber?: string }[],
  now: Date = new Date(),
): CarImportPartition {
  const seen = new Set(existing.map(carDedupeKey));
  const result: CarImportPartition = { toImport: [], skippedDuplicates: [], skippedInvalid: [] };
  for (const row of rows) {
    const { car, error } = buildImportedCar(row, now);
    if (error) {
      result.skippedInvalid.push({ name: car.name || '(بدون اسم)', reason: error });
      continue;
    }
    const key = carDedupeKey(car);
    if (seen.has(key)) {
      result.skippedDuplicates.push(car.name);
      continue;
    }
    seen.add(key);
    result.toImport.push(car);
  }
  return result;
}

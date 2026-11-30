import { describe, expect, it } from 'vitest';
import {
  REPAIR_PART_TEXT_LIMITS,
  normalizeRepairPartText,
  repairPartTextError,
} from '@/domain/repairPartText';

describe('repairPartText', () => {
  it('accepts normal part data', () => {
    expect(repairPartTextError({ name: 'شاشة ايفون 13', brand: 'Apple', notes: 'أصلية' })).toBeNull();
  });

  it('rejects a very long part name', () => {
    const error = repairPartTextError({ name: 'Q'.repeat(REPAIR_PART_TEXT_LIMITS.name.max + 1) });
    expect(error).toContain('اسم القطعة');
    expect(error).toContain(String(REPAIR_PART_TEXT_LIMITS.name.max));
  });

  it('rejects long compatible models and notes', () => {
    expect(repairPartTextError({ compatible_models: 'M'.repeat(301) })).toContain('الموديلات المتوافقة');
    expect(repairPartTextError({ notes: 'N'.repeat(1001) })).toContain('الملاحظات');
  });

  it('truncates legacy oversized values', () => {
    const result = normalizeRepairPartText({ name: 'Q'.repeat(3000), notes: 'N'.repeat(5000) });
    expect(result.name).toHaveLength(REPAIR_PART_TEXT_LIMITS.name.max);
    expect(result.notes).toHaveLength(REPAIR_PART_TEXT_LIMITS.notes.max);
  });
});

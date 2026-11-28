import { describe, expect, it } from 'vitest';
import { parseProductCondition } from '@/domain/productConditions';

describe('parseProductCondition', () => {
  it('maps Arabic labels exported to Excel back to canonical values', () => {
    expect(parseProductCondition('جديد')).toBe('new');
    expect(parseProductCondition('جديدة')).toBe('new');
    expect(parseProductCondition('مستعمل')).toBe('used');
    expect(parseProductCondition('مستعملة')).toBe('used');
    expect(parseProductCondition('كالجديد')).toBe('like_new');
    expect(parseProductCondition('معطل')).toBe('broken');
  });

  it('accepts English values in any case and separator', () => {
    expect(parseProductCondition('NEW')).toBe('new');
    expect(parseProductCondition('Like New')).toBe('like_new');
    expect(parseProductCondition('like-new')).toBe('like_new');
    expect(parseProductCondition('like_new')).toBe('like_new');
    expect(parseProductCondition('used')).toBe('used');
    expect(parseProductCondition('broken')).toBe('broken');
  });

  it('falls back to new for empty or unknown values', () => {
    expect(parseProductCondition(undefined)).toBe('new');
    expect(parseProductCondition(null)).toBe('new');
    expect(parseProductCondition('  ')).toBe('new');
    expect(parseProductCondition('something else')).toBe('new');
  });
});

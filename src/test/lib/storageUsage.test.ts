import { describe, expect, it } from 'vitest';
import { DEFAULT_STORAGE_QUOTA_BYTES, estimateStorageUsage, formatStorageSize } from '@/lib/storageUsage';

describe('storage usage estimate', () => {
  it('never reports usage above the quota', () => {
    const usage = estimateStorageUsage(9_000_000); // 18MB of UTF-16 > 10MB quota
    expect(usage.percent).toBe(100);
    expect(usage.usedBytes).toBeLessThanOrEqual(DEFAULT_STORAGE_QUOTA_BYTES * 2);
  });
  it('computes a sane percentage', () => {
    expect(estimateStorageUsage(0).percent).toBe(0);
    expect(estimateStorageUsage(2_500_000).percent).toBe(47.7);
  });
  it('formats sizes in Arabic megabytes', () => {
    expect(formatStorageSize(5 * 1024 * 1024)).toBe('5.0 ميجا');
    expect(formatStorageSize(300 * 1024)).toBe('0.29 ميجا');
  });
});

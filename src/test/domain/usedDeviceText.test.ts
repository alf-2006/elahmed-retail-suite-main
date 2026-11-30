import { describe, expect, it } from 'vitest';
import { usedDeviceTextError } from '@/domain/usedDeviceText';

describe('usedDeviceTextError', () => {
  it('rejects a 3000-char device name', () => {
    expect(usedDeviceTextError({ name: 'ج'.repeat(3000) })).toContain('100');
  });

  it('rejects a 5000-char condition', () => {
    expect(usedDeviceTextError({ condition: 'ح'.repeat(5000) })).toContain('500');
  });

  it('rejects a 5000-char description', () => {
    expect(usedDeviceTextError({ description: 'و'.repeat(5000) })).toContain('1000');
  });

  it('ignores fields absent from a partial update', () => {
    expect(usedDeviceTextError({ color: 'أسود' })).toBeNull();
  });
});

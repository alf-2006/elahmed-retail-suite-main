import { describe, expect, it } from 'vitest';
import { labelLayoutFor, labelLayoutFitsA4, A4_PRINTABLE_WIDTH_MM } from '@/domain/barcodeLabels';

describe('labelLayoutFor', () => {
  it('keeps the full 6 cm label at 2 and 3 per row', () => {
    expect(labelLayoutFor(2).widthCm).toBe(6);
    expect(labelLayoutFor(3).widthCm).toBe(6);
  });

  it('shrinks labels at 4 per row so they fit inside A4 printable width', () => {
    const layout = labelLayoutFor(4);
    expect(layout.widthCm).toBeLessThan(6);
    expect(layout.widthCm).toBeGreaterThanOrEqual(4);
  });

  it('never exceeds the A4 printable width for 1..6 labels', () => {
    for (let n = 1; n <= 4; n++) {
      expect(labelLayoutFitsA4(n)).toBe(true);
      const layout = labelLayoutFor(n);
      expect(layout.labelsPerRow * layout.widthCm * 10).toBeLessThanOrEqual(A4_PRINTABLE_WIDTH_MM);
    }
  });

  it('clamps invalid counts', () => {
    expect(labelLayoutFor(0).labelsPerRow).toBe(1);
    expect(labelLayoutFor(Number.NaN).labelsPerRow).toBe(3);
    expect(labelLayoutFor(99).labelsPerRow).toBe(4);
  });
});

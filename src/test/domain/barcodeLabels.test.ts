import { describe, expect, it } from 'vitest';
import {
  A4_PRINTABLE_WIDTH_MM,
  barcodePaperFromSettings,
  barcodePaperProfile,
  barcodePrintCss,
  labelLayoutFor,
  labelLayoutFitsA4,
} from '@/domain/barcodeLabels';

describe('A4 barcode label layout', () => {
  it('keeps the full 6 cm label at 2 and 3 per row', () => {
    expect(labelLayoutFor(2).widthCm).toBe(6);
    expect(labelLayoutFor(3).widthCm).toBe(6);
  });

  it('shrinks labels at 4 per row so they fit inside A4 printable width', () => {
    const layout = labelLayoutFor(4);
    expect(layout.widthCm).toBeLessThan(6);
    expect(layout.widthCm).toBeGreaterThanOrEqual(4);
  });

  it('never exceeds the A4 printable width for 1..4 labels', () => {
    for (let n = 1; n <= 4; n += 1) {
      const profile = barcodePaperProfile('a4', n);
      expect(labelLayoutFitsA4(n)).toBe(true);
      expect(profile.labelsPerRow * profile.labelWidthMm + profile.gapMm * (profile.labelsPerRow - 1))
        .toBeLessThanOrEqual(A4_PRINTABLE_WIDTH_MM);
    }
  });

  it('clamps invalid counts', () => {
    expect(labelLayoutFor(0).labelsPerRow).toBe(1);
    expect(labelLayoutFor(Number.NaN).labelsPerRow).toBe(3);
    expect(labelLayoutFor(99).labelsPerRow).toBe(4);
  });
});

describe('barcode paper profiles', () => {
  it('uses the measured A4 margins and printable content width', () => {
    expect(barcodePaperProfile('a4', 3)).toMatchObject({
      paperWidthMm: 210,
      marginMm: 10,
      contentWidthMm: 190,
      labelsPerRow: 3,
      labelWidthMm: 60,
    });
  });

  it('uses one 52 mm label inside a 58 mm roll with 3 mm side margins', () => {
    expect(barcodePaperProfile('58', 4)).toMatchObject({
      paperWidthMm: 58,
      paperHeightMm: 36,
      marginMm: 3,
      contentWidthMm: 52,
      contentHeightMm: 30,
      labelsPerRow: 1,
      labelWidthMm: 52,
      gapMm: 0,
    });
  });

  it('uses one 70 mm label inside an 80 mm roll with 5 mm side margins', () => {
    expect(barcodePaperProfile('80', 4)).toMatchObject({
      paperWidthMm: 80,
      paperHeightMm: 40,
      marginMm: 5,
      contentWidthMm: 70,
      contentHeightMm: 30,
      labelsPerRow: 1,
      labelWidthMm: 70,
      gapMm: 0,
    });
  });

  it('keeps thermal page boxes large enough for margins and exactly one label', () => {
    for (const paper of ['58', '80'] as const) {
      const profile = barcodePaperProfile(paper, 3);
      expect(profile.paperWidthMm).toBe(profile.contentWidthMm + profile.marginMm * 2);
      expect(profile.paperHeightMm).toBe(profile.contentHeightMm + profile.marginMm * 2);
      expect(profile.labelHeightMm).toBe(profile.contentHeightMm);
      expect(profile.labelsPerRow).toBe(1);
    }
  });

  it('resolves explicit paperWidth before legacy printerName', () => {
    expect(barcodePaperFromSettings({ paperWidth: 58, printerName: '80mm Thermal Printer' })).toBe('58');
    expect(barcodePaperFromSettings({ printerName: '58mm Thermal Printer' })).toBe('58');
    expect(barcodePaperFromSettings({ printerName: '80mm Thermal Printer' })).toBe('80');
    expect(barcodePaperFromSettings({})).toBe('a4');
  });

  it('keeps the print grid inside the measured area and clips overflowing content', () => {
    const css = barcodePrintCss(barcodePaperProfile('58'));
    expect(css).toContain('@page { size: 58mm 36mm; margin: 3mm; }');
    expect(css).toContain('body { width: 52mm; max-width: 52mm;');
    expect(css).toContain('flex-direction: column');
    expect(css).toContain('width: 52mm; height: 30mm;');
    expect(css).toContain('break-after: page');
    expect(css).toContain('page-break-after: always');
    expect(css).toContain('break-after: auto; page-break-after: auto;');
    expect(css).toContain('overflow: hidden');
    expect(css).toContain('text-overflow: ellipsis');
    expect(css).not.toContain('padding: 8px');
  });

  it('emits an explicit page height for 80 mm labels too', () => {
    const css = barcodePrintCss(barcodePaperProfile('80'));
    expect(css).toContain('@page { size: 80mm 40mm; margin: 5mm; }');
    expect(css).not.toContain('80mm auto');
  });

  it('keeps A4 labels in the multi-column grid', () => {
    const css = barcodePrintCss(barcodePaperProfile('a4', 3));
    expect(css).toContain('@page { size: A4; margin: 10mm; }');
    expect(css).toContain('grid-template-columns: repeat(3, 60mm)');
    expect(css).toContain('grid-auto-rows: 30mm');
    expect(css).not.toContain('page-break-after: always');
  });
});

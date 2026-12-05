// ============================================================
// Barcode label paper profiles
// ============================================================

/** Barcode paper choices are intentionally independent from transaction writes. */
export type BarcodePaper = 'a4' | '58' | '80';

/** Printable paper dimensions used by the label printer CSS. */
export const A4_PAPER_WIDTH_MM = 210;
export const A4_PAPER_HEIGHT_MM = 297;
export const A4_PRINTABLE_WIDTH_MM = 190;
export const A4_MARGIN_MM = 10;
export const THERMAL_58_MARGIN_MM = 3;
export const THERMAL_80_MARGIN_MM = 5;

/** The measured gap between A4 labels (4px at 96dpi ≈ 1.06mm). */
export const LABEL_GAP_MM = 1.1;
/** Smallest A4 label width we allow when four labels share a row. */
export const MIN_LABEL_WIDTH_MM = 40;
/** Existing A4 label width before the row needs to shrink to fit. */
export const DEFAULT_LABEL_WIDTH_MM = 60;
export const LABEL_HEIGHT_MM = 30;

export interface LabelLayout {
  labelsPerRow: number;
  widthCm: number;
  /** Label height is 3 cm on both A4 and thermal profiles. */
  heightCm: number;
}

export interface BarcodePaperProfile {
  paper: BarcodePaper;
  paperWidthMm: number;
  paperHeightMm: number;
  marginMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  labelsPerRow: number;
  labelWidthMm: number;
  labelHeightMm: number;
  gapMm: number;
}

export interface BarcodePaperSettings {
  paperWidth?: unknown;
  printerName?: unknown;
}

function normalizeA4LabelsPerRow(labelsPerRow: number): number {
  return Math.min(4, Math.max(1, Math.floor(Number.isFinite(labelsPerRow) ? labelsPerRow : 3)));
}

/** Resolve the shared printer setting while preserving legacy printerName values. */
export function barcodePaperFromSettings(settings: BarcodePaperSettings | null | undefined): BarcodePaper {
  if (Number(settings?.paperWidth) === 58) return '58';
  if (Number(settings?.paperWidth) === 80) return '80';
  const printerName = String(settings?.printerName ?? '');
  if (printerName.includes('58')) return '58';
  if (printerName.includes('80')) return '80';
  return 'a4';
}

/**
 * Return dimensions whose content area cannot exceed the paper after the
 * measured side margins. Thermal rolls always print one label per row.
 */
export function barcodePaperProfile(paper: BarcodePaper, requestedLabelsPerRow = 3): BarcodePaperProfile {
  if (paper === '58') {
    return {
      paper,
      paperWidthMm: 58,
      paperHeightMm: LABEL_HEIGHT_MM + THERMAL_58_MARGIN_MM * 2,
      marginMm: THERMAL_58_MARGIN_MM,
      contentWidthMm: 58 - THERMAL_58_MARGIN_MM * 2,
      contentHeightMm: LABEL_HEIGHT_MM,
      labelsPerRow: 1,
      labelWidthMm: 58 - THERMAL_58_MARGIN_MM * 2,
      labelHeightMm: LABEL_HEIGHT_MM,
      gapMm: 0,
    };
  }
  if (paper === '80') {
    return {
      paper,
      paperWidthMm: 80,
      paperHeightMm: LABEL_HEIGHT_MM + THERMAL_80_MARGIN_MM * 2,
      marginMm: THERMAL_80_MARGIN_MM,
      contentWidthMm: 80 - THERMAL_80_MARGIN_MM * 2,
      contentHeightMm: LABEL_HEIGHT_MM,
      labelsPerRow: 1,
      labelWidthMm: 80 - THERMAL_80_MARGIN_MM * 2,
      labelHeightMm: LABEL_HEIGHT_MM,
      gapMm: 0,
    };
  }

  const labelsPerRow = normalizeA4LabelsPerRow(requestedLabelsPerRow);
  const available = A4_PRINTABLE_WIDTH_MM - LABEL_GAP_MM * (labelsPerRow - 1);
  const labelWidthMm = Math.min(
    DEFAULT_LABEL_WIDTH_MM,
    Math.max(MIN_LABEL_WIDTH_MM, Math.floor((available / labelsPerRow) * 10) / 10),
  );
  return {
    paper: 'a4',
    paperWidthMm: A4_PAPER_WIDTH_MM,
    paperHeightMm: A4_PAPER_HEIGHT_MM,
    marginMm: A4_MARGIN_MM,
    contentWidthMm: A4_PRINTABLE_WIDTH_MM,
    contentHeightMm: A4_PAPER_HEIGHT_MM - A4_MARGIN_MM * 2,
    labelsPerRow,
    labelWidthMm,
    labelHeightMm: LABEL_HEIGHT_MM,
    gapMm: LABEL_GAP_MM,
  };
}

/** Backwards-compatible A4 layout used by existing callers and tests. */
export function labelLayoutFor(labelsPerRow: number): LabelLayout {
  const profile = barcodePaperProfile('a4', labelsPerRow);
  return {
    labelsPerRow: profile.labelsPerRow,
    widthCm: profile.labelWidthMm / 10,
    heightCm: profile.labelHeightMm / 10,
  };
}

/** هل التخطيط بيدخل في عرض الورقة؟ (يستخدم في الاختبارات والتحقق) */
export function labelLayoutFitsA4(labelsPerRow: number): boolean {
  const profile = barcodePaperProfile('a4', labelsPerRow);
  return profile.labelsPerRow * profile.labelWidthMm + profile.gapMm * (profile.labelsPerRow - 1)
    <= profile.contentWidthMm + 0.01;
}

/**
 * Shared print CSS. Keeping the width and margins in one place prevents the
 * old A4 padding from pushing the last label outside the printable area.
 */
export function barcodePrintCss(profile: BarcodePaperProfile): string {
  const thermal = profile.paper !== 'a4';
  const pageSize = profile.paper === 'a4'
    ? 'A4'
    : `${profile.paperWidthMm}mm ${profile.paperHeightMm}mm`;
  const layout = thermal
    ? `display: flex; flex-direction: column; gap: 0;`
    : `display: grid; grid-template-columns: repeat(${profile.labelsPerRow}, ${profile.labelWidthMm}mm); gap: ${profile.gapMm}mm; grid-auto-rows: ${profile.labelHeightMm}mm; align-items: start;`;
  const thermalBreak = thermal
    ? 'break-inside: avoid; page-break-inside: avoid; break-after: page; page-break-after: always;'
    : 'break-inside: avoid; page-break-inside: avoid;';
  return `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff !important; color: #000 !important; font-family: Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow-x: hidden; }
@page { size: ${pageSize}; margin: ${profile.marginMm}mm; }
body { width: ${profile.contentWidthMm}mm; max-width: ${profile.contentWidthMm}mm; margin: 0; overflow-x: hidden; }
.grid { ${layout} width: ${profile.contentWidthMm}mm; max-width: 100%; overflow: hidden; }
.grid > div { width: ${profile.labelWidthMm}mm; height: ${profile.labelHeightMm}mm; min-width: 0; max-width: 100%; max-height: ${profile.labelHeightMm}mm; overflow: hidden; background: #fff !important; color: #000 !important; ${thermalBreak} }
.grid > div:last-child { ${thermal ? 'break-after: auto; page-break-after: auto;' : ''} }
.grid span { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.grid svg { display: block; max-width: 100%; height: auto; }
`;
}

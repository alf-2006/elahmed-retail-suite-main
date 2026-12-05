import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { barcodePaperProfile, barcodePrintCss, type BarcodePaper } from '../src/domain/barcodeLabels';

/**
 * Run with the repository's normal Playwright command, for example:
 *   npx playwright test e2e/barcode-print-pdf.spec.ts
 *
 * Chromium is the only browser involved. pdfinfo/pdftotext are used instead
 * of adding a PDF parser dependency; both are already available in the QA
 * environment and make page geometry/text assertions easy to audit.
 */
function commandOutput(command: string, args: string[]): string {
  return execFileSync(command, args, { encoding: 'utf8' });
}

function millimetresToPoints(mm: number): number {
  return mm * 72 / 25.4;
}

function labelMarkup(paper: BarcodePaper, index: number): string {
  const marker = `LABEL-${paper}-${index}`;
  const code = `CODE-${paper}-${index}-12345678901234567890`;
  return `<div style="display:flex;flex-direction:column;justify-content:space-between;padding:4px;border:1px solid #000;font-size:9px;line-height:1.1">
    <span>${marker}</span>
    <span style="white-space:nowrap">LONG-PRODUCT-NAME-${paper}-${index}-WITH-EXTRA-TEXT</span>
    <svg aria-label="${code}" width="150" height="22" viewBox="0 0 150 22" role="img"><rect width="150" height="22" fill="#000"/><text x="2" y="15" fill="#fff" font-size="8">${code}</text></svg>
    <span>${code}</span>
    <span style="display:none">HIDDEN-${paper}-${index}</span>
  </div>`;
}

async function renderPdf(page: Page, paper: BarcodePaper, count: number, pdfPath: string) {
  const profile = barcodePaperProfile(paper);
  const labels = Array.from({ length: count }, (_, index) => labelMarkup(paper, index + 1)).join('');
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${barcodePrintCss(profile)}</style></head><body><div class="grid">${labels}</div></body></html>`);
  await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true });
  return profile;
}

for (const paper of ['58', '80'] as const) {
  for (const count of [2, 3] as const) {
    test(`${paper}mm prints ${count} standalone barcode labels with order and visibility`, async ({ page }) => {
      const tempDir = mkdtempSync(join(tmpdir(), 'barcode-print-pdf-'));
      const pdfPath = join(tempDir, `${paper}-${count}.pdf`);

      try {
        const profile = await renderPdf(page, paper, count, pdfPath);
        const info = commandOutput('pdfinfo', [pdfPath]);
        expect(info).toMatch(new RegExp(`Pages:\\s+${count}\\b`));

        for (let pageNumber = 1; pageNumber <= count; pageNumber += 1) {
          const pageInfo = commandOutput('pdfinfo', ['-f', String(pageNumber), '-l', String(pageNumber), pdfPath]);
          const match = pageInfo.match(/Page\s+(?:\d+\s+)?size:\s+([\d.]+) x ([\d.]+) pts/);
          expect(match, `missing PDF geometry for page ${pageNumber}`).not.toBeNull();
          expect(Number(match?.[1])).toBeCloseTo(millimetresToPoints(profile.paperWidthMm), 0);
          expect(Number(match?.[2])).toBeCloseTo(millimetresToPoints(profile.paperHeightMm), 0);
        }

        await test.info().attach(`roll-${paper}-${count}.pdf`, {path: pdfPath, contentType: 'application/pdf'});
        const text = commandOutput('pdftotext', ['-layout', pdfPath, '-']);
        const pages = text.split('\f').map((value) => value.trim()).filter(Boolean);
        expect(pages).toHaveLength(count);
        expect(pages.map((value) => value.match(new RegExp(`LABEL-${paper}-\\d+`))?.[0])).toEqual(
          Array.from({ length: count }, (_, index) => `LABEL-${paper}-${index + 1}`),
        );
        for (let index = 1; index <= count; index += 1) {
          expect(pages[index - 1]).toContain(`CODE-${paper}-${index}-12345678901234567890`);
          expect(pages[index - 1]).not.toContain(`HIDDEN-${paper}-${index}`);
        }
      } finally {
        // Keep the test hermetic; the PDF is only an intermediate assertion artifact.
        rmSync(tempDir, { recursive: true, force: true });
      }
    });
  }
}

test('A4 keeps three barcode labels on one printable page in order', async ({ page }) => {
  const tempDir = mkdtempSync(join(tmpdir(), 'barcode-print-pdf-a4-'));
  const pdfPath = join(tempDir, 'a4-3.pdf');

  try {
    const profile = await renderPdf(page, 'a4', 3, pdfPath);
    const info = commandOutput('pdfinfo', [pdfPath]);
    expect(info).toMatch(/Pages:\s+1\b/);
    const pageInfo = commandOutput('pdfinfo', ['-f', '1', '-l', '1', pdfPath]);
    const match = pageInfo.match(/Page\s+(?:\d+\s+)?size:\s+([\d.]+) x ([\d.]+) pts/);
    expect(match, 'missing A4 PDF geometry').not.toBeNull();
    expect(Number(match?.[1])).toBeCloseTo(millimetresToPoints(profile.paperWidthMm), 0);
    expect(Number(match?.[2])).toBeCloseTo(millimetresToPoints(profile.paperHeightMm), 0);

    await test.info().attach('a4-3.pdf', { path: pdfPath, contentType: 'application/pdf' });
    const text = commandOutput('pdftotext', ['-layout', pdfPath, '-']);
    expect(text).toContain('LABEL-a4-1');
    expect(text).toContain('LABEL-a4-2');
    expect(text).toContain('LABEL-a4-3');
    expect(text).not.toContain('HIDDEN-a4-');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

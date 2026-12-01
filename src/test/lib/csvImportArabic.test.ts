import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { decodeCsvBytes, isTextImportFile } from '@/lib/csvDecode';

// "الاسم,الباركود" بترميز windows-1256 (زي ما Excel العربي بيصدّر CSV على ويندوز)
const CP1256_HEADER = new Uint8Array([0xc7, 0xe1, 0xc7, 0xd3, 0xe3, 0x2c, 0xc7, 0xe1, 0xc8, 0xc7, 0xd1, 0xdf, 0xe6, 0xcf]);
const ROW = new Uint8Array([0xe3, 0xe6, 0xc8, 0xed, 0xe1, 0x2c, 0x31, 0x32, 0x33, 0x34, 0x35]);

describe('Arabic CSV import', () => {
  it('detects csv/txt files as text imports', () => {
    expect(isTextImportFile('products.csv')).toBe(true);
    expect(isTextImportFile(' PRODUCTS.CSV ')).toBe(true);
    expect(isTextImportFile('stock.xlsx')).toBe(false);
  });

  it('decodes windows-1256 CSV headers instead of showing mojibake', () => {
    const text = decodeCsvBytes(CP1256_HEADER);
    expect(text).toContain('الاسم');
    expect(text).toContain('الباركود');
    expect(text).not.toContain('\uFFFD');
  });

  it('parses the decoded CSV with the same path the import dialog uses', () => {
    const bytes = new Uint8Array([...CP1256_HEADER, 0x0a, ...ROW]);
    const workbook = XLSX.read(decodeCsvBytes(bytes), { type: 'string', raw: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
    expect(rows[0]).toEqual(['الاسم', 'الباركود']);
    expect(String(rows[1][0])).toBe('موبيل');
    expect(String(rows[1][1])).toBe('12345');
  });
});

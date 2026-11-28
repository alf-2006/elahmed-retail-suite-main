import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, isTextImportFile } from '@/lib/csvDecode';

const encode = (text: string) => new TextEncoder().encode(text);

describe('decodeCsvBytes', () => {
  it('decodes UTF-8 without BOM (Arabic)', () => {
    expect(decodeCsvBytes(encode('اسم السيارة,سنة الصنع\nكامري,2022'))).toBe('اسم السيارة,سنة الصنع\nكامري,2022');
  });

  it('strips the UTF-8 BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...encode('اسم')]);
    expect(decodeCsvBytes(bytes)).toBe('اسم');
  });

  it('decodes UTF-16LE with BOM', () => {
    const text = 'اسم';
    const bytes = new Uint8Array([0xff, 0xfe, ...new Uint8Array(Array.from(text).flatMap((ch) => {
      const code = ch.charCodeAt(0);
      return [code & 0xff, code >> 8];
    }))]);
    expect(decodeCsvBytes(bytes)).toBe(text);
  });

  it('falls back to Windows-1256 for Arabic ANSI CSV exports', () => {
    // "اسم" encoded as Windows-1256
    const bytes = new Uint8Array([0xc7, 0xd3, 0xe3]);
    expect(decodeCsvBytes(bytes)).toBe('اسم');
  });
});

describe('isTextImportFile', () => {
  it('detects csv and txt files', () => {
    expect(isTextImportFile('cars.csv')).toBe(true);
    expect(isTextImportFile('CARS.CSV')).toBe(true);
    expect(isTextImportFile(' data.txt ')).toBe(true);
    expect(isTextImportFile('cars.xlsx')).toBe(false);
  });
});

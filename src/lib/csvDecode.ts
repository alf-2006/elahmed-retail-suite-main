/**
 * Decodes the raw bytes of a CSV/text file into a string, picking the right
 * encoding: UTF-8 (with or without BOM), UTF-16 (BOM) and finally the legacy
 * Windows-1256 (Arabic ANSI) used by "CSV (Comma delimited)" exports on Arabic
 * Windows machines, where Arabic headers otherwise show up as "Ø§Ø³Ù…...".
 */
export function decodeCsvBytes(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }

  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (!utf8.includes('\uFFFD')) return utf8;

  try {
    return new TextDecoder('windows-1256', { fatal: false }).decode(bytes);
  } catch {
    return utf8;
  }
}

/** True when the file should be decoded as text (CSV) instead of being parsed as a binary workbook. */
export function isTextImportFile(fileName: string): boolean {
  return /\.(csv|txt)$/i.test(fileName.trim());
}

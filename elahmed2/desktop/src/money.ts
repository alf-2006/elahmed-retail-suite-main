const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
    .trim()
}

function toSafeNumber(value: bigint): number | null {
  const result = Number(value)
  return Number.isSafeInteger(result) ? result : null
}

/**
 * Parse Egyptian pounds into piasters.
 *
 * Accepted examples: 1234, 1,234, 1,234.5, ١٬٢٣٤٫٥٦
 * A decimal separator must be . or ٫ and must have one or two digits.
 * Comma and ٬ are thousands separators only, with groups of exactly three.
 */
export function parsePiasters(value: string): number | null {
  const normalized = normalizeDigits(value)
  if (!normalized || normalized.startsWith('-') || normalized.includes(' ')) return null
  if (normalized.indexOf('.') !== normalized.lastIndexOf('.')) return null

  const [whole, fraction] = normalized.split('.')
  if (fraction !== undefined && !/^\d{1,2}$/.test(fraction)) return null
  if (!whole) return null

  const validWhole = whole.includes(',')
    ? /^\d{1,3}(?:,\d{3})+$/.test(whole)
    : /^\d+$/.test(whole)
  if (!validWhole) return null

  try {
    const wholePiasters = BigInt(whole.replaceAll(',', '')) * 100n
    const fractionPiasters = BigInt((fraction ?? '').padEnd(2, '0') || '0')
    return toSafeNumber(wholePiasters + fractionPiasters)
  } catch {
    return null
  }
}

export function parseInteger(value: string): number | null {
  const normalized = normalizeDigits(value)
  if (!/^\d+$/.test(normalized)) return null
  try {
    return toSafeNumber(BigInt(normalized))
  } catch {
    return null
  }
}

function asSafeBigInt(value: number | bigint | null | undefined): bigint {
  if (typeof value === 'bigint') return value >= 0n ? value : 0n
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? BigInt(value)
    : 0n
}

export function formatPiasters(value: number | bigint | null | undefined): string {
  const safe = asSafeBigInt(value)
  const whole = safe / 100n
  const fraction = String(safe % 100n).padStart(2, '0').replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)])
  return `${whole.toLocaleString('ar-EG-u-nu-arab')}٫${fraction} ج.م`
}

export function formatCount(value: number | bigint | null | undefined): string {
  const safe = asSafeBigInt(value)
  return safe.toLocaleString('ar-EG')
}

export function makeOpId(prefix: string): string {
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `${prefix}-${id}`
}

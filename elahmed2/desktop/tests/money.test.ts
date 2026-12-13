import assert from 'node:assert/strict'
import test from 'node:test'
import { formatPiasters, parsePiasters } from '../src/money.ts'

test('accepts Egyptian currency decimals and thousands groups', () => {
  assert.equal(parsePiasters('1234.5'), 123450)
  assert.equal(parsePiasters('1,234.56'), 123456)
  assert.equal(parsePiasters('١٬٢٣٤٫٥٦'), 123456)
  assert.equal(parsePiasters('0.01'), 1)
})

test('rejects ambiguous decimal and malformed thousands syntax', () => {
  for (const value of ['1.234', '1,2,34', '1 2', '-1', '1.', '1.2.3', '1,234,56', '1,234.567']) {
    assert.equal(parsePiasters(value), null, value)
  }
})

test('uses BigInt internally and rejects values beyond the safe piaster boundary', () => {
  assert.equal(parsePiasters('90071992547409.91'), Number.MAX_SAFE_INTEGER)
  assert.equal(parsePiasters('90071992547409.92'), null)
  assert.equal(formatPiasters(Number.MAX_SAFE_INTEGER), '٩٠٬٠٧١٬٩٩٢٬٥٤٧٬٤٠٩٫٩١ ج.م')
})

test('formats piasters without floating-point rounding', () => {
  assert.equal(formatPiasters(123456), '١٬٢٣٤٫٥٦ ج.م')
  assert.equal(formatPiasters(1), '٠٫٠١ ج.م')
})

test('keeps the full amount in one Arabic numeral run in RTL', () => {
  assert.equal(formatPiasters(1750025), '١٧٬٥٠٠٫٢٥ ج.م')
})

#!/usr/bin/env node
// ============================================================
// ELAHMED RETAIL OS — License key generator (vendor side)
//
// الاستخدام:
//   GX_LICENSE_SECRET="<السر>" node scripts/license-keygen.mjs "<كود الجهاز>"
//
// السر لازم يطابق VITE_LICENSE_SECRET اللي اتبنت بيه النسخة. لو مختلف،
// المفتاح هيتولد بس التطبيق هيرفضه.
// ============================================================

import { createHmac } from 'node:crypto';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const GROUPS = 4;
const GROUP_SIZE = 4;

function base32(bytes, chars) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length && output.length < chars; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5 && output.length < chars) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return output.padEnd(chars, '0');
}

export function licenseKeyForMachine(machineId, secret) {
  const normalized = String(machineId ?? '').trim();
  if (!normalized) return '';
  const digest = createHmac('sha256', secret).update(`elahmed-license:${normalized}`, 'utf8').digest();
  const body = base32(digest, GROUPS * GROUP_SIZE);
  const groups = [];
  for (let i = 0; i < body.length; i += GROUP_SIZE) groups.push(body.slice(i, i + GROUP_SIZE));
  return ['GX', ...groups].join('-');
}

const isMain = process.argv[1] && process.argv[1].endsWith('license-keygen.mjs');
if (isMain) {
  const machineId = process.argv[2];
  const secret = process.env.GX_LICENSE_SECRET || 'GLEAMEX-DEV-SECRET-2026';
  if (!machineId) {
    console.error('الاستخدام: node scripts/license-keygen.mjs "<كود الجهاز>"');
    process.exit(1);
  }
  console.log(licenseKeyForMachine(machineId, secret));
}

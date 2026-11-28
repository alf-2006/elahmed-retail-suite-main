#!/usr/bin/env node
// ============================================================
// Domain contract check
// ------------------------------------------------------------
// The frontend (src/domain/types.ts) and the API server
// (server/prisma/schema.prisma) describe the same business
// vocabulary in two places. This script fails CI when the two
// definitions drift apart, so a new status/role/payment method
// can never silently exist on one side only.
// ============================================================
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const schemaPath = resolve(root, 'server/prisma/schema.prisma');
const typesPath = resolve(root, 'src/domain/types.ts');

// Frontend union name -> Prisma enum name (+ legacy aliases that only
// exist in the local (Electron/SQLite) data model and are mapped on sync).
const MAPPING = {
  UserRole: { prisma: 'UserRole', legacy: { user: 'employee', super_admin: 'owner' } },
  PaymentMethod: { prisma: 'PaymentMethod', legacy: {} },
  StockMovementType: { prisma: 'StockMovementType', legacy: {} },
};

function parsePrismaEnums(source) {
  const enums = {};
  const re = /enum\s+(\w+)\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(source))) {
    enums[m[1]] = m[2]
      .split('\n')
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter((line) => line && !line.startsWith('@@'))
      .map((line) => line.split(/\s+/)[0]);
  }
  return enums;
}

function parseTsUnion(source, name) {
  const re = new RegExp(`export\\s+type\\s+${name}\\s*=([^;]+);`);
  const m = re.exec(source);
  if (!m) return null;
  return [...m[1].matchAll(/'([^']+)'/g)].map((v) => v[1]);
}

const enums = parsePrismaEnums(readFileSync(schemaPath, 'utf8'));
const types = readFileSync(typesPath, 'utf8');

const problems = [];
for (const [tsName, { prisma, legacy }] of Object.entries(MAPPING)) {
  const tsValues = parseTsUnion(types, tsName);
  const prismaValues = enums[prisma];
  if (!tsValues) {
    problems.push(`src/domain/types.ts: union ${tsName} not found`);
    continue;
  }
  if (!prismaValues) {
    problems.push(`server/prisma/schema.prisma: enum ${prisma} not found`);
    continue;
  }
  const prismaSet = new Set(prismaValues);
  const tsSet = new Set(tsValues);
  for (const value of tsValues) {
    if (prismaSet.has(value)) continue;
    if (legacy[value] && prismaSet.has(legacy[value])) continue;
    problems.push(`${tsName}: frontend value '${value}' has no counterpart in Prisma enum ${prisma}`);
  }
  for (const value of prismaValues) {
    if (tsSet.has(value)) continue;
    problems.push(`${tsName}: Prisma value '${value}' is missing from the frontend union`);
  }
}

if (problems.length > 0) {
  console.error('[domain-contract] drift detected between src/domain/types.ts and server/prisma/schema.prisma:');
  for (const p of problems) console.error('  - ' + p);
  console.error('\nFix both sides (or add a documented legacy alias in scripts/check-domain-contract.mjs).');
  process.exit(1);
}

console.log('[domain-contract] OK — frontend unions and Prisma enums are in sync.');

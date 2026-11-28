#!/usr/bin/env node
// يحقن قائمة ملفات dist/assets داخل dist/sw.js ليعمل التطبيق أوفلاين من أول زيارة.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const distDir = 'dist';
const assetsDir = join(distDir, 'assets');
const swPath = join(distDir, 'sw.js');

function walk(dir, base = '') {
  const entries = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = `${base}/${name}`;
    if (statSync(full).isDirectory()) entries.push(...walk(full, rel));
    else if (/\.(js|css|woff2?|ttf|png|jpg|jpeg|svg|webp|ico)$/i.test(name)) entries.push(rel);
  }
  return entries;
}

let files;
try {
  files = walk(assetsDir, '/assets');
} catch {
  console.error('[sw-precache] dist/assets غير موجود، تخطي.');
  process.exit(0);
}

const manifest = JSON.stringify(files);
const sw = readFileSync(swPath, 'utf8');
const marker = /const PRECACHE_MANIFEST = \[[^\]]*\];/;
if (!marker.test(sw)) {
  console.error('[sw-precache] لم يتم العثور على PRECACHE_MANIFEST في sw.js');
  process.exit(1);
}
writeFileSync(swPath, sw.replace(marker, `const PRECACHE_MANIFEST = ${manifest};`));
console.log(`[sw-precache] تم تسجيل ${files.length} ملفًا للتخزين المؤقت.`);

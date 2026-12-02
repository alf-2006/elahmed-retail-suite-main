import fs from 'node:fs';
import path from 'node:path';

const guideDir = path.resolve('docs/guide');
const required = [
  'README.md',
  'shopkeeper-handbook.md',
  'faq-troubleshooting.md',
  'first-day-checklist.md',
];
const failures = [];

for (const file of required) {
  const filePath = path.join(guideDir, file);
  if (!fs.existsSync(filePath)) {
    failures.push(`${file}: الملف المطلوب غير موجود`);
  }
}

const markdownLink = /\[[^\]]+\]\(([^)]+)\)/g;
const headingPattern = /^#{1,6}\s+(.+?)\s*#*\s*$/gm;
const githubSlug = (heading) => heading
  .trim()
  .toLowerCase()
  .replace(/[^\p{L}\p{N}\s_-]/gu, '')
  .replace(/\s+/g, '-');

const headingsByFile = new Map();
for (const file of required) {
  const filePath = path.join(guideDir, file);
  if (!fs.existsSync(filePath)) continue;
  const source = fs.readFileSync(filePath, 'utf8');
  headingsByFile.set(filePath, new Set([...source.matchAll(headingPattern)].map(match => githubSlug(match[1]))));
}

for (const file of required) {
  const filePath = path.join(guideDir, file);
  if (!fs.existsSync(filePath)) continue;
  const source = fs.readFileSync(filePath, 'utf8');
  for (const match of source.matchAll(markdownLink)) {
    const target = match[1].trim();
    if (!target || target.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    const [relativePath, fragment] = target.split('#', 2);
    const resolved = path.resolve(path.dirname(filePath), relativePath);
    if (!fs.existsSync(resolved)) {
      failures.push(`${file}: رابط مكسور -> ${target}`);
    } else if (fragment && !headingsByFile.get(resolved)?.has(fragment.toLowerCase())) {
      failures.push(`${file}: anchor غير موجود -> ${target}`);
    }
  }
}

if (failures.length > 0) {
  console.error('فشل فحص روابط دليل الكاشير:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`تم فحص ${required.length} ملفات دليل ونجحت الروابط المحلية.`);

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const required = ['README.md', 'shopkeeper-handbook.md', 'faq-troubleshooting.md', 'first-day-checklist.md'];
export const githubSlug = heading => heading.trim().toLowerCase()
  .replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');

export function checkGuideLinks(guideDir, appSource) {
  const failures = [];
  const headingsByFile = new Map();
  for (const file of required) {
    const filePath = path.join(guideDir, file);
    if (!fs.existsSync(filePath)) failures.push(`${file}: الملف المطلوب غير موجود`);
    else {
      const counts = new Map();
      const anchors = new Set();
      for (const match of fs.readFileSync(filePath, 'utf8').matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
        const base = githubSlug(match[1]);
        const count = counts.get(base) || 0;
        anchors.add(count ? `${base}-${count}` : base);
        counts.set(base, count + 1);
      }
      headingsByFile.set(filePath, anchors);
    }
  }
  for (const file of required) {
    const filePath = path.join(guideDir, file);
    if (!fs.existsSync(filePath)) continue;
    const source = fs.readFileSync(filePath, 'utf8');
    for (const match of source.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target = match[1].trim();
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) {
        failures.push(`${file}: رابط خارجي غير مسموح في الدليل المحلي -> ${target}`);
        continue;
      }
      const [relativePath, fragment] = target.split('#', 2);
      const resolved = relativePath ? path.resolve(path.dirname(filePath), decodeURIComponent(relativePath)) : filePath;
      if (!headingsByFile.has(resolved)) failures.push(`${file}: رابط خارج ملفات الدليل أو مكسور -> ${target}`);
      else if (fragment && !headingsByFile.get(resolved).has(decodeURIComponent(fragment).toLowerCase())) failures.push(`${file}: anchor غير موجود -> ${target}`);
    }
    if (appSource) {
      for (const match of source.matchAll(/`(\/[a-z][a-z0-9/-]*)`/g)) {
        if (!appSource.includes(`path="${match[1]}"`)) failures.push(`${file}: مسار التطبيق غير موجود -> ${match[1]}`);
      }
    }
  }
  return failures;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const failures = checkGuideLinks(path.resolve('docs/guide'), fs.readFileSync('src/App.tsx', 'utf8'));
  if (failures.length) {
    console.error('فشل فحص روابط ومسارات دليل الكاشير:\n' + failures.map(item => `- ${item}`).join('\n'));
    process.exit(1);
  }
  console.log(`تم فحص ${required.length} ملفات دليل: الروابط المحلية والـanchors ومسارات التطبيق ناجحة.`);
}

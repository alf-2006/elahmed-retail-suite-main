import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkGuideLinks } from './check-guide-links.mjs';

function fixture(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retail-guide-'));
  for (const file of ['README.md', 'shopkeeper-handbook.md', 'faq-troubleshooting.md', 'first-day-checklist.md']) fs.writeFileSync(path.join(dir, file), '# دليل عربي\n');
  try { run(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test('valid local Arabic heading and declared application route pass', () => fixture(dir => {
  fs.appendFileSync(path.join(dir, 'README.md'), '[دليل](shopkeeper-handbook.md#دليل-عربي)\n[هنا](#دليل-عربي)\n`/pos`\n');
  assert.deepEqual(checkGuideLinks(dir, '<Route path="/pos" />'), []);
}));
test('same-file missing anchor is rejected (previously silently skipped)', () => fixture(dir => {
  fs.appendFileSync(path.join(dir, 'README.md'), '[مكسور](#مفقود)\n');
  assert.match(checkGuideLinks(dir).join('\n'), /anchor غير موجود/);
}));
test('missing document and non-existent route are rejected', () => fixture(dir => {
  fs.appendFileSync(path.join(dir, 'README.md'), '[مكسور](missing.md)\n`/not-a-route`\n');
  assert.equal(checkGuideLinks(dir, '<Route path="/pos" />').length, 2);
}));
test('external links cannot bypass the local-guide contract', () => fixture(dir => {
  fs.appendFileSync(path.join(dir, 'README.md'), '[خارج](https://example.invalid/)\n');
  assert.match(checkGuideLinks(dir).join('\n'), /رابط خارجي/);
}));

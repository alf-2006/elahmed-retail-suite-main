'use strict';
// QA ONLY. The current licensing design embeds its value in renderer JS;
// this ephemeral value is not a production secret and must never be reused.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
assert.equal(process.cwd(), root, 'Run from repository root');
const pkg = require(path.join(root, 'package.json'));
assert.equal(pkg.version, '3.1.3-rc.1', 'Job-local prerelease version required');
assert.equal(pkg.private, true);
const licensingPath = path.join(root, 'src/domain/licensing.ts');
const htmlPath = path.join(root, 'index.html');
const originalLicense = fs.readFileSync(licensingPath, 'utf8');
const originalHtml = fs.readFileSync(htmlPath, 'utf8');
const declaration = /export const LICENSE_SECRET: string =\s*\(typeof import\.meta[^;]+;/;
assert.match(originalLicense, declaration, 'Licensing declaration changed: review QA isolation');
assert.match(originalHtml, /<body>/);
const qaValue = `QA-ONLY-${crypto.randomBytes(48).toString('hex')}`;
let result;
try {
  // Job-local source patch removes the fixed development fallback entirely.
  fs.writeFileSync(licensingPath, originalLicense.replace(declaration,
    'export const LICENSE_SECRET: string = import.meta.env.VITE_LICENSE_SECRET;'));
  fs.writeFileSync(htmlPath, originalHtml.replace('<body>', `<body>
  <aside id="qa-build-warning" role="note" style="position:fixed;bottom:0;left:0;right:0;z-index:2147483647;background:#7f1d1d;color:white;text-align:center;padding:6px;pointer-events:none;font:14px sans-serif">QA TESTING ${pkg.version} — NOT FOR SALE — نسخة اختبار فقط، ليست للبيع</aside>`));
  result = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'electron'], {
    cwd: root, stdio: 'inherit',
    env: { ...process.env, VITE_LICENSE_SECRET: qaValue },
  });
} finally {
  fs.writeFileSync(licensingPath, originalLicense);
  fs.writeFileSync(htmlPath, originalHtml);
}
if (result.error) throw result.error;
assert.equal(result.status, 0, 'Electron renderer/main/preload build failed');
const dist = path.join(root, 'dist');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(file) : [file];
});
let qaValuePresent = false;
for (const file of walk(dist)) {
  const content = fs.readFileSync(file);
  assert.equal(content.includes(Buffer.from('GLEAMEX-DEV-SECRET-2026')), false,
    'Fixed development licensing fallback must not appear in QA output');
  qaValuePresent ||= content.includes(Buffer.from(qaValue));
}
assert.ok(qaValuePresent, 'Build did not embed the ephemeral QA licensing value');
assert.ok(fs.readFileSync(path.join(dist, 'index.html'), 'utf8').includes(`QA TESTING ${pkg.version}`));
console.log('QA build verified: prerelease, visible NOT FOR SALE label, ephemeral QA value, no fixed development fallback.');

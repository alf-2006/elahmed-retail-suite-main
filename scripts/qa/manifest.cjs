'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const output = path.resolve('release-qa');
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
assert.equal(sha, process.env.GITHUB_SHA);
const pkg = require('../../package.json');
assert.equal(pkg.version, '3.1.3-rc.1');
const smoke = JSON.parse(fs.readFileSync(path.join(output, 'windows-smoke.json'), 'utf8'));
assert.equal(smoke.sourceSHA, sha);
assert.equal(smoke.silentNSISInstall, 'passed');
assert.equal(smoke.appDatabaseIntegrity, 'ok');
assert.equal(smoke.sqliteWriteReopenIntegrity, 'ok');
const files = fs.readdirSync(output).filter((name) => name.endsWith('-Setup.exe'));
assert.equal(files.length, 1);
const artifacts = files.map((name) => {
  const buffer = fs.readFileSync(path.join(output, name));
  assert.ok(buffer.length > 0);
  return { name, sizeBytes: buffer.length, sizeMiB: Number((buffer.length / 1024 / 1024).toFixed(2)),
    sha256: crypto.createHash('sha256').update(buffer).digest('hex') };
});
// Conservative per-run cap; account-wide storage still requires owner review.
assert.ok(artifacts.reduce((size, file) => size + file.sizeBytes, 0) < 400 * 1024 * 1024,
  'QA upload exceeds 400 MiB cap; review before uploading');
const lock = require('../../package-lock.json');
fs.writeFileSync(path.join(output, 'qa-manifest.json'), JSON.stringify({
  classification: 'QA TESTING ONLY - NOT FOR SALE - UNSIGNED',
  version: pkg.version, sourceSHA: sha, dispatchRef: process.env.GITHUB_REF,
  runId: process.env.GITHUB_RUN_ID, runAttempt: process.env.GITHUB_RUN_ATTEMPT,
  runnerOS: process.env.RUNNER_OS, imageOS: process.env.ImageOS, imageVersion: process.env.ImageVersion,
  buildNode: process.versions.node,
  electron: lock.packages['node_modules/electron'].version,
  betterSqlite3: lock.packages['node_modules/better-sqlite3'].version,
  electronBuilder: lock.packages['node_modules/electron-builder'].version,
  signing: 'none', publish: 'never', licenseValue: 'ephemeral random QA ONLY; deliberately not recorded',
  testedScope: smoke.scope, artifacts,
}, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'SHA256SUMS.txt'), artifacts.map((file) => `${file.sha256}  ${file.name}`).join('\n') + '\n');
fs.writeFileSync(path.join(output, 'QA-NOT-FOR-SALE.txt'),
  `QA TESTING ONLY - NOT FOR SALE - UNSIGNED\nVersion: ${pkg.version}\nSource SHA: ${sha}\n` +
  `Installer: ${artifacts[0].sizeBytes} bytes (${artifacts[0].sizeMiB} MiB)\n` +
  'GitHub-hosted Windows VM smoke test only. NOT customer field acceptance.\n' +
  'No release, tag, update feed, production secrets or license keys are published.\n' +
  'Licensing value is random QA-only and extractable from this bundle; never reuse it for sale.\n' +
  'Do not install against customer data. QA app identity and temporary test data are isolated.\n');
console.log(JSON.stringify(artifacts, null, 2));

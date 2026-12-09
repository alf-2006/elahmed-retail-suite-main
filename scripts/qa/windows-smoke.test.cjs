'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { createRendererSendSync, requireFromElectronEvaluate, resolvePackagedModulePath } = require('./windows-smoke.cjs');

test('Windows smoke resolver loads Node built-ins without a lexical require', () => {
  const loadedPath = requireFromElectronEvaluate('node:path');
  assert.equal(loadedPath.resolve('a', 'b'), path.resolve('a', 'b'));
});


test('packaged module paths require a captured resourcesPath', () => {
  assert.equal(resolvePackagedModulePath('C:\\app\\resources', 'node_modules', 'better-sqlite3'), path.join('C:\\app\\resources', 'app.asar', 'node_modules', 'better-sqlite3'));
  assert.throws(() => resolvePackagedModulePath(undefined, 'node_modules', 'better-sqlite3'), /resourcesPath must be captured/);
});

test('renderer sendSync awaits window.evaluate and returns the resolved IPC value', async () => {
  const calls = [];
  const sendSync = createRendererSendSync({
    evaluate: async (_callback, payload) => {
      calls.push(payload);
      return { ok: true, id: 'resolved-row' };
    },
  });
  const response = await sendSync('db-sync:product_batches:add', { id: 'resolved-row' });
  assert.deepEqual(response, { ok: true, id: 'resolved-row' });
  assert.deepEqual(calls, [{ channel: 'db-sync:product_batches:add', args: [{ id: 'resolved-row' }] }]);
  assert.equal(response instanceof Promise, false);
});


test('damage smoke has correlated handler completion and renderer lifecycle evidence', () => {
  const source = require('node:fs').readFileSync(require.resolve('./windows-smoke.cjs'), 'utf8');
  assert.match(source, /handler-begin/);
  assert.match(source, /batch-handler-begin/);
  assert.match(source, /damage-batch-after-ipc-insert/);
  assert.match(source, /handler-complete/);
  assert.match(source, /handler-error/);
  assert.match(source, /page-close/);
  assert.match(source, /page-crash/);
  assert.match(source, /electron-process-exit/);
  assert.match(source, /const product = await sendSync/);
  assert.match(source, /const batch = await sendSync/);
  assert.match(source, /const duplicate = await checkout/);
  assert.match(source, /await sendSync\('db-sync:shift_closings:buildSummary'/);
  assert.match(source, /damageBatch = await sendSync/);
  assert.match(source, /damaged = await sendSync/);
});

test('packaged QA version is consistently stamped as 3.1.3-rc.1', () => {
  const fs = require('node:fs');
  const root = path.resolve(__dirname, '../..');
  const build = fs.readFileSync(path.join(root, 'scripts/qa/build.cjs'), 'utf8');
  const manifest = fs.readFileSync(path.join(root, 'scripts/qa/manifest.cjs'), 'utf8');
  const smoke = fs.readFileSync(require.resolve('./windows-smoke.cjs'), 'utf8');
  for (const source of [build, manifest, smoke]) {
    assert.match(source, /3\.1\.3-rc\.1/);
    assert.doesNotMatch(source, /3\.1\.2-rc\.1/);
  }
});

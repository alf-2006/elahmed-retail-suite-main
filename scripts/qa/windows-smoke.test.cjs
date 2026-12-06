'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { requireFromElectronEvaluate, resolvePackagedModulePath } = require('./windows-smoke.cjs');

test('Windows smoke resolver loads Node built-ins without a lexical require', () => {
  const loadedPath = requireFromElectronEvaluate('node:path');
  assert.equal(loadedPath.resolve('a', 'b'), path.resolve('a', 'b'));
});


test('packaged module paths require a captured resourcesPath', () => {
  assert.equal(resolvePackagedModulePath('C:\\app\\resources', 'node_modules', 'better-sqlite3'), path.join('C:\\app\\resources', 'app.asar', 'node_modules', 'better-sqlite3'));
  assert.throws(() => resolvePackagedModulePath(undefined, 'node_modules', 'better-sqlite3'), /resourcesPath must be captured/);
});

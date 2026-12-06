'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const { requireFromElectronEvaluate } = require('./windows-smoke.cjs');

test('Windows smoke resolver loads Node built-ins without a lexical require', () => {
  const loadedPath = requireFromElectronEvaluate('node:path');
  assert.equal(loadedPath.resolve('a', 'b'), path.resolve('a', 'b'));
});

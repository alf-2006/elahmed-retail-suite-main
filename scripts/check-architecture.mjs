#!/usr/bin/env node
/**
 * Architecture boundary check for ElAhmed Retail Suite.
 *
 * Enforces the layer split documented in ARCHITECTURE.md:
 *  - domain/ (business rules + calculations) stays framework- and storage-free
 *  - UI (pages/components/hooks/contexts/layouts) never talks to SQLite/Prisma directly
 *  - data/ and repositories/ never import React UI modules
 *
 * Run with: npm run check:architecture
 * Exits non-zero when a violation is found, so it can gate CI.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const srcDir = join(root, 'src');

const IMPORT_RE = /(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;

/** Remove comments so documentation mentions of `window`/`localStorage` don't trigger findings. */
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry) && !/\.d\.ts$/.test(entry)) out.push(full);
  }
  return out;
}

const layerOf = (relPath) => {
  const parts = relPath.split(sep);
  return parts.length > 1 ? parts[0] : '';
};

const isUiPath = (layer) => ['pages', 'components', 'hooks', 'contexts', 'layouts'].includes(layer);
const isDomainPath = (layer) => layer === 'domain';
const isDataPath = (layer) => ['data', 'repositories'].includes(layer);

const rules = [
  {
    name: 'domain has no React/UI imports',
    applies: (layer) => isDomainPath(layer),
    test: (spec) => /^react(-dom)?(\/|$)/.test(spec) || /@\/(pages|components|contexts|hooks|layouts)\//.test(spec),
    message: 'Business logic must stay independent from React and UI modules.',
  },
  {
    name: 'domain has no storage/transport imports',
    applies: (layer) => isDomainPath(layer),
    test: (spec) =>
      /@\/(data|repositories|services)\//.test(spec) ||
      /electron|better-sqlite3|@prisma|axios/.test(spec),
    message: 'Business logic must not read storage or call transport layers.',
  },
  {
    name: 'UI does not talk to SQLite/Prisma/Electron internals directly',
    applies: (layer) => isUiPath(layer),
    test: (spec) => /better-sqlite3|@prisma|from\s+['"]electron['"]|@\/\.\.\/electron\//.test(spec),
    message: 'Route persistence through services or the electronDataBridge preload API.',
  },
  {
    name: 'data/repositories do not import React UI',
    applies: (layer) => isDataPath(layer),
    test: (spec) => /^react(-dom)?(\/|$)/.test(spec) || /@\/(pages|components|layouts)\//.test(spec),
    message: 'Data modules must not depend on presentational components.',
  },
];

const violations = [];

for (const file of walk(srcDir)) {
  const rel = relative(srcDir, file);
  const layer = layerOf(rel);
  const source = readFileSync(file, 'utf8');

  if (isDomainPath(layer) && /\b(localStorage|sessionStorage)\b|\bwindow\./.test(stripComments(source))) {
    violations.push({
      file: `src/${rel}`,
      rule: 'domain has no browser globals',
      detail: 'Move storage side effects out of domain into data/migrations or data modules.',
      spec: '(browser global)',
    });
  }

  for (const rule of rules) {
    if (!rule.applies(layer)) continue;
    for (const match of source.matchAll(IMPORT_RE)) {
      const spec = match[1];
      if (rule.test(spec, source)) {
        violations.push({ file: `src/${rel}`, rule: rule.name, detail: rule.message, spec });
      }
    }
  }
}

if (violations.length === 0) {
  console.log('[architecture] OK — layer boundaries are respected.');
  process.exit(0);
}

console.error(`[architecture] ${violations.length} boundary violation(s):`);
for (const v of violations) {
  console.error(`- ${v.file}  [${v.rule}]  (${v.spec})\n    ${v.detail}`);
}
process.exit(1);

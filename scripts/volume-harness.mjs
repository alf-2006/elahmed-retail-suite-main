#!/usr/bin/env node
/**
 * In-vitro volume baseline for the local SQLite data path.
 *
 * This intentionally benchmarks the SQLite engine only. It does not claim to
 * measure React rendering, browser IPC, or network latency.
 *
 * Run from the repository root:
 *   npm run perf:volume -- --out /tmp/volume-baseline.json
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import Database from 'better-sqlite3';

const DEFAULT_PRODUCTS = 5_000;
const DEFAULT_INVOICES = 30_000;
const DEFAULT_RUNS = 7;
const DEFAULT_WARMUP = 2;
const FIXTURE_SEED = 20261202;
const REPORT_START = '2026-02-01';
const REPORT_END = '2026-03-01';

function parseArgs(argv) {
  const args = { products: DEFAULT_PRODUCTS, invoices: DEFAULT_INVOICES, runs: DEFAULT_RUNS, warmup: DEFAULT_WARMUP };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node scripts/volume-harness.mjs [options]\n\nOptions:\n  --products N   Product fixture count (default ${DEFAULT_PRODUCTS})\n  --invoices N   Invoice fixture count (default ${DEFAULT_INVOICES})\n  --runs N       Measured runs per operation (default ${DEFAULT_RUNS})\n  --warmup N     Warm-up runs per operation (default ${DEFAULT_WARMUP})\n  --db PATH      New SQLite file path; refuses to overwrite an existing file\n  --out PATH     Write the JSON evidence report to PATH\n  --keep-db      Keep the temporary database when --db is omitted\n`);
      process.exit(0);
    }
    if (!arg.startsWith('--')) throw new Error(`Unknown argument: ${arg}`);
    const key = arg.slice(2);
    if (key === 'keep-db') {
      args.keepDb = true;
      continue;
    }
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for --${key}`);
    i += 1;
    if (['products', 'invoices', 'runs', 'warmup'].includes(key)) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new Error(`--${key} must be a positive integer`);
      args[key] = parsed;
    } else if (key === 'db' || key === 'out') {
      args[key] = path.resolve(value);
    } else {
      throw new Error(`Unknown option: --${key}`);
    }
  }
  if (args.products < 1 || args.invoices < 1) throw new Error('Fixture counts must be positive');
  return args;
}

function money(cents) {
  return Number((cents / 100).toFixed(2));
}

function productFixture(index) {
  const padded = String(index).padStart(5, '0');
  return {
    id: `product-${padded}`,
    name: `Fixture Product ${padded}`,
    barcode: `FV-${padded}`,
    cost: money(700 + (index % 31) * 25),
    price: money(1_000 + (index % 41) * 37),
  };
}

function itemCountFor(invoiceIndex) {
  return 1 + (invoiceIndex % 4);
}

function createSchema(db) {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      barcode TEXT NOT NULL UNIQUE,
      costPrice REAL NOT NULL,
      salePrice REAL NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      deletedAt TEXT
    );
    CREATE TABLE sales (
      id TEXT PRIMARY KEY,
      invoiceNumber TEXT NOT NULL UNIQUE,
      date TEXT NOT NULL,
      subtotal REAL NOT NULL,
      discount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      totalCost REAL NOT NULL,
      grossProfit REAL NOT NULL,
      paymentMethod TEXT NOT NULL,
      voidedAt TEXT
    );
    CREATE TABLE sale_items (
      id TEXT PRIMARY KEY,
      saleId TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
      productId TEXT NOT NULL REFERENCES products(id),
      name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      price REAL NOT NULL,
      cost REAL NOT NULL,
      lineDiscount REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_products_barcode ON products(barcode);
    CREATE INDEX idx_products_name ON products(name);
    CREATE INDEX idx_sales_date ON sales(date);
    CREATE INDEX idx_sale_items_saleId ON sale_items(saleId);
    CREATE INDEX idx_sale_items_productId ON sale_items(productId);
  `);
}

function buildFixture(db, productsCount, invoicesCount) {
  const expected = {
    productCount: productsCount,
    invoiceCount: invoicesCount,
    lineItemCount: 0,
    reportInvoiceCount: 0,
    reportItemQty: 0,
    reportTotal: 0,
    reportTotalCost: 0,
    reportGrossProfit: 0,
  };
  const productRows = Array.from({ length: productsCount }, (_, index) => productFixture(index));
  const productByIndex = productRows;
  const insertProduct = db.prepare(`INSERT INTO products (id, name, barcode, costPrice, salePrice, quantity) VALUES (?, ?, ?, ?, ?, ?)`);
  const insertSale = db.prepare(`INSERT INTO sales (id, invoiceNumber, date, subtotal, discount, total, totalCost, grossProfit, paymentMethod) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`);
  const insertItem = db.prepare(`INSERT INTO sale_items (id, saleId, productId, name, qty, price, cost) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const reportStart = Date.parse(`${REPORT_START}T00:00:00Z`);
  const insert = db.transaction(() => {
    for (const product of productRows) {
      insertProduct.run(product.id, product.name, product.barcode, product.cost, product.price, 100);
    }
    for (let invoiceIndex = 0; invoiceIndex < invoicesCount; invoiceIndex += 1) {
      const saleId = `sale-${String(invoiceIndex).padStart(5, '0')}`;
      const invoiceNumber = `ACC-${String(invoiceIndex + 1).padStart(6, '0')}`;
      const date = new Date(reportStart + (invoiceIndex % 90) * 86_400_000).toISOString().slice(0, 10);
      const lineCount = itemCountFor(invoiceIndex);
      let subtotalCents = 0;
      let totalCostCents = 0;
      const itemRows = [];
      for (let lineIndex = 0; lineIndex < lineCount; lineIndex += 1) {
        const product = productByIndex[(invoiceIndex * 17 + lineIndex * 29) % productsCount];
        const qty = 1 + ((invoiceIndex + lineIndex) % 3);
        subtotalCents += Math.round(product.price * 100) * qty;
        totalCostCents += Math.round(product.cost * 100) * qty;
        itemRows.push([
          `sale-item-${invoiceIndex}-${lineIndex}`,
          saleId,
          product.id,
          product.name,
          qty,
          product.price,
          product.cost,
        ]);
        expected.lineItemCount += 1;
        if (date >= REPORT_START && date < REPORT_END) {
          expected.reportItemQty += qty;
        }
      }
      const subtotal = money(subtotalCents);
      const totalCost = money(totalCostCents);
      const grossProfit = money(subtotalCents - totalCostCents);
      insertSale.run(saleId, invoiceNumber, date, subtotal, subtotal, totalCost, grossProfit, invoiceIndex % 2 === 0 ? 'cash' : 'card');
      for (const itemRow of itemRows) insertItem.run(...itemRow);
      if (date >= REPORT_START && date < REPORT_END) {
        expected.reportInvoiceCount += 1;
        expected.reportTotal += subtotal;
        expected.reportTotalCost += totalCost;
        expected.reportGrossProfit += grossProfit;
      }
    }
  });
  const started = performance.now();
  insert();
  const buildMs = performance.now() - started;
  expected.reportTotal = money(Math.round(expected.reportTotal * 100));
  expected.reportTotalCost = money(Math.round(expected.reportTotalCost * 100));
  expected.reportGrossProfit = money(Math.round(expected.reportGrossProfit * 100));
  return { expected, buildMs };
}

function nearestRank(values, quantile) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * quantile) - 1));
  return sorted[index];
}

function summarize(values) {
  return {
    runs: values.length,
    medianMs: nearestRank(values, 0.5),
    p95Ms: nearestRank(values, 0.95),
    minMs: Math.min(...values),
    maxMs: Math.max(...values),
  };
}

function assertClose(actual, expected, label) {
  if (Math.abs(Number(actual) - Number(expected)) > 0.001) {
    throw new Error(`${label} mismatch: expected ${expected}, got ${actual}`);
  }
}

function runOperation(db, name, query, parameters, validate, runs, warmup) {
  const statement = db.prepare(query);
  for (let i = 0; i < warmup; i += 1) validate(statement.all(...parameters));
  const samples = [];
  let sampleResult;
  for (let i = 0; i < runs; i += 1) {
    const started = performance.now();
    sampleResult = statement.all(...parameters);
    samples.push(Number((performance.now() - started).toFixed(4)));
    validate(sampleResult);
  }
  return { name, timing: summarize(samples), result: sampleResult };
}

function runChecks(db, expected, productsCount, invoicesCount, runs, warmup) {
  const checks = [];
  checks.push(runOperation(
    db,
    'product_search_exact',
    `SELECT id, name, barcode FROM products WHERE deletedAt IS NULL AND (name = ? OR barcode = ?) LIMIT 20`,
    [productFixture(Math.min(1234, productsCount - 1)).name, productFixture(Math.min(1234, productsCount - 1)).barcode],
    (rows) => {
      if (rows.length !== 1) throw new Error(`exact product search expected 1 row, got ${rows.length}`);
    },
    runs,
    warmup,
  ));
  checks.push(runOperation(
    db,
    'product_search_prefix',
    `SELECT id, name, barcode FROM products WHERE deletedAt IS NULL AND name LIKE ? ORDER BY name LIMIT 50`,
    ['Fixture Product 0123%'],
    (rows) => {
      const expectedRows = productsCount > 1239 ? 10 : Math.max(0, productsCount - 1230);
      if (rows.length !== expectedRows) throw new Error(`prefix product search expected ${expectedRows} rows, got ${rows.length}`);
    },
    runs,
    warmup,
  ));
  checks.push(runOperation(
    db,
    'report_date_range',
    `WITH item_totals AS (
       SELECT saleId, SUM(qty) AS itemQty
       FROM sale_items
       GROUP BY saleId
     )
     SELECT COUNT(*) AS invoiceCount,
            COALESCE(SUM(s.total), 0) AS total,
            COALESCE(SUM(s.totalCost), 0) AS totalCost,
            COALESCE(SUM(s.grossProfit), 0) AS grossProfit,
            COALESCE(SUM(item_totals.itemQty), 0) AS itemQty
     FROM sales s
     LEFT JOIN item_totals ON item_totals.saleId = s.id
     WHERE s.voidedAt IS NULL AND s.date >= ? AND s.date < ?`,
    [REPORT_START, REPORT_END],
    (rows) => {
      const row = rows[0];
      if (Number(row.invoiceCount) !== expected.reportInvoiceCount) throw new Error(`report invoice count mismatch: expected ${expected.reportInvoiceCount}, got ${row.invoiceCount}`);
      if (Number(row.itemQty) !== expected.reportItemQty) throw new Error(`report item qty mismatch: expected ${expected.reportItemQty}, got ${row.itemQty}`);
      assertClose(row.total, expected.reportTotal, 'report total');
      assertClose(row.totalCost, expected.reportTotalCost, 'report total cost');
      assertClose(row.grossProfit, expected.reportGrossProfit, 'report gross profit');
    },
    runs,
    warmup,
  ));
  checks.push(runOperation(
    db,
    'line_item_integrity',
    `SELECT COUNT(*) AS lineItemCount, COUNT(DISTINCT saleId) AS invoiceCount FROM sale_items`,
    [],
    (rows) => {
      if (Number(rows[0].lineItemCount) !== expected.lineItemCount) throw new Error(`line item count mismatch: expected ${expected.lineItemCount}, got ${rows[0].lineItemCount}`);
      if (Number(rows[0].invoiceCount) !== invoicesCount) throw new Error(`line item invoice count mismatch: expected ${invoicesCount}, got ${rows[0].invoiceCount}`);
    },
    runs,
    warmup,
  ));
  return checks;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const tempDir = args.db ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'gleamex-volume-'));
  const dbPath = args.db ?? path.join(tempDir, 'volume-fixture.sqlite');
  if (fs.existsSync(dbPath)) throw new Error(`Refusing to overwrite existing SQLite file: ${dbPath}`);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  let db;
  let evidence;
  try {
    db = new Database(dbPath);
    createSchema(db);
    const fixture = buildFixture(db, args.products, args.invoices);
    const checks = runChecks(db, fixture.expected, args.products, args.invoices, args.runs, args.warmup);
    const counts = db.prepare(`SELECT
      (SELECT COUNT(*) FROM products) AS products,
      (SELECT COUNT(*) FROM sales) AS invoices,
      (SELECT COUNT(*) FROM sale_items) AS lineItems
    `).get();
    if (Number(counts.products) !== args.products || Number(counts.invoices) !== args.invoices || Number(counts.lineItems) !== fixture.expected.lineItemCount) {
      throw new Error(`fixture count mismatch: ${JSON.stringify(counts)}`);
    }
    evidence = {
      harness: 'GLEAMEX VOLUME SQLite baseline',
      generatedAt: new Date().toISOString(),
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      sqlite: db.prepare('SELECT sqlite_version() AS version').get().version,
      seed: FIXTURE_SEED,
      fixture: {
        products: args.products,
        invoices: args.invoices,
        lineItems: fixture.expected.lineItemCount,
        dateRange: { start: REPORT_START, endExclusive: REPORT_END },
      },
      database: {
        path: dbPath,
        journalMode: db.pragma('journal_mode', { simple: true }),
        pageCount: db.pragma('page_count', { simple: true }),
        pageSize: db.pragma('page_size', { simple: true }),
      },
      buildMs: Number(fixture.buildMs.toFixed(3)),
      correctness: {
        counts,
        expectedReport: fixture.expected,
        checks: checks.map(({ name, result }) => ({ name, result })),
      },
      timings: checks.map(({ name, timing }) => ({ name, ...timing })),
      interpretation: 'SQL timings only; excludes React rendering, browser localStorage, Electron IPC, and network.',
    };
    const json = JSON.stringify(evidence, null, 2);
    if (args.out) {
      fs.mkdirSync(path.dirname(args.out), { recursive: true });
      fs.writeFileSync(args.out, `${json}\n`, 'utf8');
    }
    console.log(json);
  } finally {
    if (db) db.close();
    if (tempDir && !args.keepDb) fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(`VOLUME HARNESS FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}

#!/usr/bin/env node
/**
 * Browser-only storage probe for the 5k/30k generated payload.
 *
 * It starts a loopback HTTP server, creates the fixture inside Chromium, and
 * attempts one localStorage write. It deliberately reports no UI timing: this
 * is a storage-capacity constraint probe, not an application benchmark.
 *
 * Run from the repository root:
 *   npm run perf:volume:browser -- --out /tmp/volume-browser.json
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const DEFAULT_PRODUCTS = 5_000;
const DEFAULT_INVOICES = 30_000;

function parseArgs(argv) {
  const args = { products: DEFAULT_PRODUCTS, invoices: DEFAULT_INVOICES };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node scripts/volume-browser.mjs [options]\n\nOptions:\n  --products N   Product fixture count (default ${DEFAULT_PRODUCTS})\n  --invoices N   Invoice fixture count (default ${DEFAULT_INVOICES})\n  --out PATH     Write the JSON evidence report to PATH\n`);
      process.exit(0);
    }
    if (arg === '--products' || arg === '--invoices') {
      const value = Number.parseInt(argv[i + 1] ?? '', 10);
      if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${arg} must be a positive integer`);
      args[arg.slice(2)] = value;
      i += 1;
    } else if (arg === '--out') {
      if (!argv[i + 1]) throw new Error('--out needs a path');
      args.out = path.resolve(argv[i + 1]);
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

function fixturePageScript(productsCount, invoicesCount) {
  return `
    (() => {
      const products = [];
      const invoices = [];
      let lineItems = 0;
      for (let i = 0; i < ${productsCount}; i += 1) {
        const padded = String(i).padStart(5, '0');
        products.push({
          id: 'product-' + padded,
          name: 'Fixture Product ' + padded,
          barcode: 'FV-' + padded,
          costPrice: 7 + (i % 31) * 0.25,
          salePrice: 10 + (i % 41) * 0.37,
          quantity: 100
        });
      }
      for (let i = 0; i < ${invoicesCount}; i += 1) {
        const items = [];
        const itemCount = 1 + (i % 4);
        for (let line = 0; line < itemCount; line += 1) {
          const productIndex = (i * 17 + line * 29) % ${productsCount};
          const product = products[productIndex];
          const qty = 1 + ((i + line) % 3);
          items.push({ productId: product.id, name: product.name, qty, price: product.salePrice, cost: product.costPrice });
          lineItems += 1;
        }
        invoices.push({
          id: 'sale-' + String(i).padStart(5, '0'),
          invoiceNumber: 'ACC-' + String(i + 1).padStart(6, '0'),
          date: '2026-02-' + String(1 + (i % 28)).padStart(2, '0'),
          items,
          total: items.reduce((sum, item) => sum + item.qty * item.price, 0)
        });
      }
      const serialized = JSON.stringify({ products, invoices });
      const key = 'gleamex_volume_probe_fixture';
      let stored = false;
      let errorName = null;
      let errorMessage = null;
      try {
        localStorage.removeItem(key);
        localStorage.setItem(key, serialized);
        stored = localStorage.getItem(key)?.length === serialized.length;
      } catch (error) {
        errorName = error?.name ?? 'UnknownError';
        errorMessage = error?.message ?? String(error);
      } finally {
        localStorage.removeItem(key);
      }
      return {
        products: products.length,
        invoices: invoices.length,
        lineItems,
        serializedBytes: new TextEncoder().encode(serialized).byteLength,
        serializedChars: serialized.length,
        stored,
        errorName,
        errorMessage,
        storageEstimate: navigator.storage?.estimate ? 'available-but-not-used-as-quota' : 'unavailable'
      };
    })()
  `;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const server = http.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end('<!doctype html><title>GLEAMEX volume probe</title>');
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
    const probe = await page.evaluate(fixturePageScript(args.products, args.invoices));
    const evidence = {
      harness: 'GLEAMEX browser localStorage capacity probe',
      generatedAt: new Date().toISOString(),
      browser: await browser.version(),
      origin: `http://127.0.0.1:${port}/`,
      fixture: { products: args.products, invoices: args.invoices, lineItems: probe.lineItems },
      probe,
      interpretation: probe.stored
        ? 'The generated payload fit this Chromium profile; this still measures storage only, not UI performance.'
        : 'The generated payload did not fit localStorage in this Chromium profile; use the SQLite harness for volume timings.',
      limitations: [
        'The page is a minimal loopback probe, not the GLEAMEX UI.',
        'The write uses one localStorage key and is not a claim that the application can render this dataset.',
        'No network request or remote measurement is made.',
      ],
    };
    const json = JSON.stringify(evidence, null, 2);
    if (args.out) {
      fs.mkdirSync(path.dirname(args.out), { recursive: true });
      fs.writeFileSync(args.out, `${json}\n`, 'utf8');
    }
    console.log(json);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(`VOLUME BROWSER PROBE FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});

#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = process.env.F24_RUNTIME || '/home/ubuntu/retail-dec/f24-fifo-web-runtime';
const run = path.join(root, 'after');
const out = path.join(run, 'evidence');
const r = JSON.parse(fs.readFileSync(path.join(out, 'results.json')));
const expectedSha = fs.readFileSync('/home/ubuntu/retail-dec/f24-verified-head', 'utf8').trim();
assert.equal(r.sourceSha, expectedSha); assert.equal(fs.readFileSync(path.join(run, 'source-sha.txt'), 'utf8').trim(), expectedSha); assert.equal(r.status, 'passed'); assert.deepEqual(r.pageErrors, []);
let count = 0;
for (const [name, hash] of Object.entries(r.scriptAssets)) { assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(run, 'www', name))).digest('hex'), hash, name); count++; }
assert(count > 40);
const proof = name => JSON.parse(fs.readFileSync(path.join(out, name + '.json')));
const stages = [
  ['03-received-stock-and-fifo-four', 4, 0],
  ['06-writeoff-stock-and-fifo-two', 2, 2],
  ['07-writeoff-reload-retained', 2, 2],
  ['09-writeoff-new-tab-retained', 2, 2],
  ['10-edit-restores-original-lot-to-three', 3, 1],
  ['11-edit-reload-retained', 3, 1],
  ['13-edit-new-tab-retained', 3, 1],
  ['14-delete-restores-original-lot-to-four', 4, 0],
  ['15-delete-reload-retained', 4, 0],
  ['16-delete-new-tab-retained', 4, 0],
];
const ids = r.businessIds;
for (const [name, qty, damageQty] of stages) {
  const b = proof(name).business;
  assert.equal(b.products.length, 1); assert.equal(b.products[0].id, ids.productId); assert.equal(b.products[0].quantity, qty);
  assert.equal(b.batches.length, 1); assert.equal(b.batches[0].id, ids.batchId); assert.equal(b.batches[0].productId, ids.productId); assert.equal(b.batches[0].quantity, 4); assert.equal(b.batches[0].remainingQty, qty); assert.equal(b.batches[0].costPrice, 25000);
  assert.equal(b.documents.length, damageQty ? 1 : 0);
  if (damageQty) { const d = b.documents[0]; assert.equal(d.id, ids.damageId); assert.equal(d.productId, ids.productId); assert.equal(d.quantity, damageQty); assert.equal(d.totalLoss, damageQty * 25000); assert.deepEqual(d.stockEffect, { version: 1, productId: ids.productId, quantity: damageQty, allocations: [{ batchId: ids.batchId, quantity: damageQty, costPrice: 25000 }], unbatchedQuantity: 0 }); }
}
for (const o of r.observations) { if ('inventory' in o) assert.equal(o.inventory, o.expectedInventory, o.name); if ('loss' in o) assert.equal(o.loss, o.expectedLoss, o.name); }
const paid = proof('02-fully-paid-linked-invoice').business;
assert.equal(paid.invoices.length, 1); assert.equal(paid.invoices[0].id, ids.invoiceId); assert.equal(paid.invoices[0].status, 'paid'); assert.equal(paid.invoices[0].paidAmount, 100000); assert.equal(paid.invoices[0].remaining, 0); assert.equal(paid.payments.length, 1); assert.equal(paid.payments[0].reference, ids.invoiceId); assert.equal(paid.payments[0].amount, 100000);
const final = proof('17-final-report-after-reopen').business;
assert.deepEqual(final.movements.filter(x => x.referenceId === ids.damageId).map(x => [x.previousQuantity, x.quantityChange, x.newQuantity]), [[4, -2, 2], [2, 1, 3], [3, 1, 4]]);
assert.equal(final.batches[0].id, ids.batchId); assert.equal(final.batches[0].remainingQty, 4); assert.equal(final.invoices.length, 1); assert.equal(final.payments.length, 1);
const originalHash = crypto.createHash('sha256').update(fs.readFileSync('/home/ubuntu/retail-dec/f24-pr/docs/qa/dec-2026/f24-web/EVIDENCE.sha256')).digest('hex');
assert.equal(originalHash, '050fd238a1997954d9c9a510fe264c957e09399e5ad3ad329a0ac70a8c26c789');
const summary = { status: 'PASS', validatedAt: new Date().toISOString(), sourceSha: r.sourceSha, loadedJavaScriptAssetsVerified: count, owner: 'Fresh ordinary first-run owner; ephemeral password excluded', product: 'Normal public mobile-accessory cable product, no opening stock', paidReceipt: { quantity: 4, unitCost: 25000, total: 100000, paid: 100000, remaining: 0, linkedTreasuryPayment: true }, onHandAndFifo: [4, 2, 3, 4], loss: [0, 50000, 25000, 0], displayedInventory: [100000, 50000, 75000, 100000], exactOriginalLotRestored: true, allocationsValidated: true, writeoffMovementTriples: [[4, -2, 2], [2, 1, 3], [3, 1, 4]], reloadAndNewTabRetained: true, pageErrors: r.pageErrors, originalEvidenceManifestUnchanged: true, businessIds: ids, scope: 'Compiled WEB only; normal UI happy paths, synthetic isolated data. No browser-process persistence claim, fault injection, or concurrent-writer crash-safety claim.' };
fs.writeFileSync(path.join(root, 'verified-summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('PASS: exact source, loaded JS fingerprints, fully-paid linked receipt, same-lot FIFO 4→2→3→4, document allocations, movements, displayed reports, reload/new-tab retention, prior evidence unchanged.');

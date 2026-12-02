#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = process.env.F24_RUNTIME || '/home/ubuntu/retail-dec/f24-web-runtime';
const expectedSha = { before: 'e90d40aba72b4655ef2a911e4cdbb7910d1f2fc3', after: 'aa49a3ae8b43c6468032193c4e916aff11576b9c' };
const targetNames = {
  'core-paid-writeoff': ['كابل اختبار مدفوع'],
  'zero-versus-missing': ['دفعة مجانية اختبار', 'رصيد يدوي بدون دفعة اختبار'],
  'mixed-fifo-precision': ['تكاليف مختلطة اختبار', 'تكلفة مساندة اختبار'],
};
const inventoryKeys = ['gx_products','gx_mobiles_v2','gx_mobile_accessories_v1','gx_devices_v2','gx_computers_v2','gx_cars','gx_car_oils','gx_car_spare_parts','gx_used_devices_v1','gx_warehouse_items','gx_computer_accessories_v1','gx_device_accessories_v1','gx_mobile_spare_parts_v1','gx_computer_spare_parts_v1','gx_device_spare_parts_v1'];
const untouched = ['gx_sales_v2','gx_returns_v2','gx_expenses_v1','gx_other_revenue_v1','gx_maintenance_orders_v1','gx_installments_v1','gx_repairs','gx_customers'];
const summary = { validatedAt: new Date().toISOString(), revisions: {} };
for (const label of ['before', 'after']) {
  const dir = path.join(root, label);
  const r = JSON.parse(fs.readFileSync(path.join(dir, 'evidence/results.json')));
  assert.equal(r.sourceSha, expectedSha[label]);
  assert.equal(fs.readFileSync(path.join(dir, 'source-sha.txt'), 'utf8').trim(), expectedSha[label]);
  assert.equal(r.scenarios.length, 3);
  const rev = { sourceSha: r.sourceSha, scriptAssetsVerified: 0, businessWriteAuditEvents: 0, storageRemovals: 0, noUnexpectedBusinessRecords: true, scenarios: [] };
  for (const [name, digest] of Object.entries(r.scriptAssets)) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'www', name))).digest('hex'), digest, `compiled script ${name}`);
    rev.scriptAssetsVerified++;
  }
  assert(rev.scriptAssetsVerified > 40, 'actual compiled app loaded');
  for (const s of r.scenarios) {
    assert.equal(s.status, 'completed');
    assert.deepEqual(s.pageErrors || [], []);
    assert(s.storageAudit.length > 0, 'CDP audit active');
    rev.businessWriteAuditEvents += s.storageAudit.length;
    for (const event of s.storageAudit) {
      if (event.event === 'domStorageItemsCleared' || event.event === 'domStorageItemRemoved') rev.storageRemovals++;
      if (inventoryKeys.includes(event.key)) {
        for (const x of event.records || []) assert(targetNames[s.id].includes(x.name), `unexpected inventory write ${event.key}: ${x.name}`);
      }
      if (event.key === 'gx_product_batches_v1') {
        for (const x of event.records || []) assert(targetNames[s.id].includes(x.name), `unexpected batch write ${x.name}`);
      }
      if (event.key === 'gx_damaged_items_v1' && (event.count || 0) > 0) {
        assert.equal(s.id, 'core-paid-writeoff'); assert.equal(event.count, 1);
        assert.equal(event.records[0].name, targetNames[s.id][0]); assert.equal(event.records[0].totalLoss, 50000);
      }
      if (untouched.includes(event.key)) assert.equal(event.count || 0, 0, `unexpected ordinary-flow records: ${event.key}`);
    }
    const observations = s.observations.filter(x => 'inventory' in x || 'loss' in x).map(x => ({ name: x.name, expectedInventory: x.expectedInventory, inventory: x.inventory, expectedLoss: x.expectedLoss, loss: x.loss }));
    if (label === 'after') {
      for (const o of observations) {
        if ('expectedInventory' in o && o.expectedInventory !== undefined) assert.equal(o.inventory, o.expectedInventory, o.name);
        if ('expectedLoss' in o && o.expectedLoss !== undefined) assert.equal(o.loss, o.expectedLoss, o.name);
      }
    }
    rev.scenarios.push({ id: s.id, observations });
  }
  assert.equal(rev.storageRemovals, 0, 'no storage clears/removals in ordinary synthetic flows');
  const scenario = id => r.scenarios.find(s => s.id === id);
  const observation = (id, name) => scenario(id).observations.find(x => x.name === name);
  assert.equal(observation('core-paid-writeoff', 'paid-stock-kpi').inventory, 100000);
  assert.equal(observation('core-paid-writeoff', 'paid-stock-kpi').loss, 0);
  assert.equal(observation('core-paid-writeoff', 'reload-retains-real-50000').loss, 50000);
  assert.equal(observation('core-paid-writeoff', 'reload-retains-real-50000').inventory, 50000);
  assert.equal(observation('zero-versus-missing', 'active-zero-batch-kpi').inventory, label === 'before' ? 4440 : 0);
  assert.equal(observation('zero-versus-missing', 'missing-fallback-plus-zero').inventory, label === 'before' ? 4940 : 500);
  assert.equal(observation('mixed-fifo-precision', 'mixed-value-kpi').inventory, label === 'before' ? 499.99 : 500);
  const core = JSON.parse(fs.readFileSync(path.join(dir, 'evidence/core-paid-writeoff-genuine-writeoff-created.json'))).state;
  assert.equal(core.gx_purchase_invoices.length, 1);
  assert.equal(core.gx_purchase_invoices[0].status, 'paid');
  assert.equal(core.gx_purchase_invoices[0].paidAmount, 100000);
  assert.equal(core.gx_purchase_invoices[0].remaining, 0);
  assert.equal(core.gx_wallet_transactions.filter(x => x.subType === 'purchase_payment' && x.reference === core.gx_purchase_invoices[0].id && x.amount === 100000).length, 1);
  assert.equal(core.gx_damaged_items_v1.length, 1);
  assert.equal(core.gx_damaged_items_v1[0].productId, core.gx_mobile_accessories_v1[0].id);
  assert.equal(core.gx_mobile_accessories_v1[0].quantity, 2);
  assert.equal(core.gx_stock_movements_v2.length, 1);
  assert.deepEqual([core.gx_stock_movements_v2[0].previousQuantity, core.gx_stock_movements_v2[0].quantityChange, core.gx_stock_movements_v2[0].newQuantity], [4, -2, 2]);
  summary.revisions[label] = rev;
}
fs.writeFileSync(path.join(root, 'verified-summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log('PASS: exact before/after hashes, loaded compiled script digests, three normal UI shops per revision, paid stock treasury movement, real writeoff/link/quantity, expected red-to-green values, and zero unexpected business writes/removals.');

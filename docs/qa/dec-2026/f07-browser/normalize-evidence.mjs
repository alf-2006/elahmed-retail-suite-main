import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const input = process.argv[2];
if (!input) throw new Error('Usage: node normalize-evidence.mjs RUN_DIR [OUTPUT_DIR]');
const source = resolve(input);
const output = resolve(process.argv[3] || mkdtempSync(join(tmpdir(), 'f07-normalized-')));
mkdirSync(output, { recursive: true });
const evidence = JSON.parse(readFileSync(join(source, 'normalized-evidence.json'), 'utf8'));
const digest = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const afterSales = evidence.checkpoints.filter(c => /^sale-\d+-confirmed$/.test(c.label));
const perSale = afterSales.map(checkpoint => {
  const index = checkpoint.expectedSales;
  const state = checkpoint.state;
  const sale = state.sales.find(s => s.invoiceNumber === `ACC-${String(index).padStart(6, '0')}`);
  const reopenBeforeLogin = evidence.checkpoints.find(c => c.label === `sale-${index}-reopened-before-login`);
  const reopenAfterLogin = evidence.checkpoints.find(c => c.label === `sale-${index}-reopened-after-login`);
  const receipt = evidence.receipts.find(r => r.index === index);
  return {
    index, receiptShown: receipt,
    durableSale: sale,
    drawerMovementBySaleReference: state.movements.filter(m => m.reference === sale.id),
    inventoryMovementBySaleReference: state.stockMovements.filter(m => m.referenceId === sale.id),
    afterConfirmation: { assertions: checkpoint.assertions, saleCount: state.sales.length, counter: state.counter, ledgerTotal: state.ledgerTotal, drawerMovementCount: state.movements.length, inventory: state.inventory },
    profileReopen: { beforeLoginAssertions: reopenBeforeLogin?.assertions || 'NOT_RUN', afterLoginAssertions: reopenAfterLogin?.assertions || 'NOT_RUN', confirmedStateSha256: digest(state), beforeLoginStateSha256: reopenBeforeLogin ? digest(reopenBeforeLogin.state) : null, afterLoginStateSha256: reopenAfterLogin ? digest(reopenAfterLogin.state) : null },
  };
});
const final = evidence.checkpoints.at(-1);
const bundleFiles = [];
function visit(directory, relative = '') {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const name = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) visit(join(directory, entry.name), name);
    else bundleFiles.push({ path: name, sha256: createHash('sha256').update(readFileSync(join(directory, entry.name))).digest('hex') });
  }
}
visit(join(source, 'bundle'));
bundleFiles.sort((a, b) => a.path.localeCompare(b.path));
const normalized = {
  schema: 1, label: evidence.label, result: evidence.result, source: evidence.source, sourceAtEnd: evidence.sourceAtEnd || null,
  scope: evidence.scope, externalRequestsBlocked: evidence.externalRequestsBlocked,
  bundle: { fileCount: bundleFiles.length, manifestSha256: digest(bundleFiles), files: bundleFiles },
  checkpoints: { total: evidence.checkpoints.length, passed: evidence.checkpoints.filter(c => c.assertions === 'PASS').length, labels: evidence.checkpoints.map(c => ({ label: c.label, assertions: c.assertions })) },
  perSale,
  final: { label: final?.label, assertions: final?.assertions, state: final?.state },
};
writeFileSync(join(output, 'evidence.json'), JSON.stringify(normalized, null, 2) + '\n');
const header = 'sale,receipt_shown,durable_sale_id,cash_amount,drawer_movement_id,drawer_reference,counter,ledger_total,first_stock,next_stock,confirmed,reopen_before_login,reopen_after_login';
const rows = perSale.map(r => [r.index, r.receiptShown.shownNumber, r.durableSale.id, r.durableSale.total, r.drawerMovementBySaleReference[0]?.id, r.drawerMovementBySaleReference[0]?.reference, r.afterConfirmation.counter, r.afterConfirmation.ledgerTotal, r.afterConfirmation.inventory[0].quantity, r.afterConfirmation.inventory[1].quantity, r.afterConfirmation.assertions, r.profileReopen.beforeLoginAssertions, r.profileReopen.afterLoginAssertions].join(','));
writeFileSync(join(output, 'sales.csv'), [header, ...rows].join('\n') + '\n');
for (const receipt of evidence.receipts) {
  if (basename(receipt.screenshot) !== receipt.screenshot || !/^receipt-\d{2}\.png$/.test(receipt.screenshot)) throw new Error('Unexpected screenshot filename.');
  copyFileSync(join(source, receipt.screenshot), join(output, receipt.screenshot));
}
if (evidence.checkpoints.some(c => c.label === 'final-ledger-UI' && c.assertions === 'PASS')) copyFileSync(join(source, 'final-ledger.png'), join(output, 'final-ledger.png'));
console.log(`${evidence.label}: ${evidence.result}; ${perSale.length} sales; ${evidence.scope.profileReopens} profile reopens; normalized output ${output}`);

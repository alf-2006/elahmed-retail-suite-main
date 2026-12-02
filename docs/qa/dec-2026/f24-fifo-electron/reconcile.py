#!/usr/bin/env python3
"""Independently reconcile published synthetic observations; no database access/writes."""
import json
import sys
from pathlib import Path

QA = Path(__file__).resolve().parent
run = sys.argv[1] if len(sys.argv) > 1 else 'final1'
data = json.loads((QA / (run + '-reconciliation.json')).read_text())
assert data['status'] == 'passed', data.get('error', data['status'])
assert data['findings'] == []
events = {e['stage']: e for e in data['events']}
opening = events['opening-ledger']['ledger']
assert len(opening['products']) == len(opening['batches']) == 1
product = opening['products'][0]
batch = opening['batches'][0]
assert product['quantity'] == batch['remainingQty'] == batch['quantity'] == 2
assert product['newCostPrice'] == batch['costPrice'] == 25000
created = events['created-ledger']['ledger']
damage = created['damaged'][0]
damage_id = damage['id']
results = []
for label, qty, loss, deltas in [('created', 2, 50000, [-2]), ('edited', 1, 25000, [-2, 1]), ('deleted', 0, 0, [-2, 1, 1])]:
    ledger = events[label + '-ledger']['ledger']
    assert ledger['readonly'] and ledger['queryOnly']
    assert ledger['integrity'] == 'ok' and ledger['foreign_key_violations'] == []
    assert ledger['sales'] == ledger['drawer'] == []
    assert ledger['products'][0]['quantity'] == 2 - qty
    assert ledger['batches'][0]['id'] == batch['id']
    assert ledger['batches'][0]['productId'] == product['id']
    assert ledger['batches'][0]['remainingQty'] == 2 - qty
    assert ledger['batches'][0]['costPrice'] == 25000
    assert [m['quantityChange'] for m in ledger['stock']] == deltas
    stock = 2
    for m in ledger['stock']:
        assert m['referenceId'] == damage_id and m['productId'] == product['id']
        assert m['previousQuantity'] == stock
        stock += m['quantityChange']
        assert m['newQuantity'] == stock
    if qty:
        assert len(ledger['damaged']) == 1
        d = ledger['damaged'][0]
        assert d['id'] == damage_id and d['productId'] == product['id']
        assert d['quantity'] == qty and d['costPrice'] == 25000 and d['estimatedLoss'] == loss
        assert d['stockEffect'] == {'version': 1, 'productId': product['id'], 'quantity': qty,
                                    'allocations': [{'batchId': batch['id'], 'quantity': qty, 'costPrice': 25000}],
                                    'unbatchedQuantity': 0}
    else:
        assert ledger['damaged'] == []
        assert ledger['products'] == opening['products']
        original = [{k: v for k, v in b.items() if k != 'updatedAt'} for b in opening['batches']]
        restored = [{k: v for k, v in b.items() if k != 'updatedAt'} for b in ledger['batches']]
        assert original == restored, 'Exact original batches must be restored, not replaced'
    for suffix in ['before-close', 'after-process-exit', 'after-new-process-launch', 'after-ui-readback']:
        assert events[label + '-restart-' + suffix]['ledger'] == ledger
    report = events[label + '-restart-all-period']
    assert report['actualInventory'] == (2 - qty) * 25000
    assert report['actualLoss'] == loss
    results.append({'stage': label, 'productQty': 2 - qty, 'batchRemainingQty': 2 - qty,
                    'batchValue': (2 - qty) * 25000, 'damageQty': qty, 'damageLoss': loss,
                    'movementDeltas': deltas, 'exactRestartEquality': True,
                    'reportInventory': report['actualInventory'], 'reportLoss': report['actualLoss']})
assert events['created-outside-today']['actualLoss'] == 0
assert events['final-closed']['ledger'] == events['deleted-ledger']['ledger']
launches = [e for e in data['events'] if e['stage'] == 'launch']
assert len(launches) == 4
pids = [e['pid'] for e in launches]
assert len(set(pids)) == 4 and all(not e['packaged'] for e in launches)
assert len([e for e in data['events'] if e['stage'] == 'whole-process-closed']) == 4
identity = json.loads((QA / 'after-source-identity.json').read_text())
assert data['commit'] == identity['commit']
summary = {'status': 'passed', 'commit': data['commit'], 'run': run,
           'startedAt': data['startedAt'], 'finishedAt': data['finishedAt'],
           'productId': product['id'], 'originalBatchId': batch['id'], 'damageId': damage_id,
           'openingQuantity': 2, 'openingUnitCost': 25000, 'openingValue': 50000,
           'stages': results, 'wholeProcessPids': pids, 'fullProcessRestarts': 3,
           'finalOriginalBatchesRestored': True,
           'exactRestorationExcludes': ['product_batches.updatedAt (expected mutation timestamp)'],
           'readOnlyExternalSqlite': True, 'sqlIntegrity': 'ok', 'foreignKeyViolations': [],
           'salesOrDrawerRowsCreated': False, 'newRedFindings': [],
           'limits': ['Linux unpackaged Electron only', 'single original FIFO lot',
                      'no Windows/package/physical printing certification',
                      'no concurrency, crash recovery, forced-failure or legacy repair certification'],
           'priorRedEvidence': '../f24-electron/FINDINGS.md (reference only, not overwritten or rerun)'}
(QA / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps(summary, indent=2))
